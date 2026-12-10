-- 0007 · Permisos, RLS y almacenamiento privado.
-- Reemplaza las políticas abiertas del prototipo (anon con "using (true)" y/o authenticated con "using (true)").
-- Borra POLÍTICAS (no datos) de las tablas gestionadas y las vuelve a crear con rol_actual().
-- Defensa en profundidad: además de RLS, se revocan los permisos de tabla a anon y se conceden a authenticated
-- solo los mínimos, por columna donde importa (un cliente no puede tocar estado, pago, anulaciones ni auditoría).
-- Es segura de repetir.

-- ── 1. Limpiar políticas anteriores y activar RLS ──────────────────────────
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
            where schemaname = 'public'
              and tablename in ('recibos','prestamos','historial','pagos','proveedores','medios_pago','medios_pago_secreto',
                                'transacciones_pago','preferencias','perfiles') loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
  -- Políticas de Storage que mencionan el bucket de comprobantes (las del prototipo y las de acceso.sql)
  for p in select schemaname, tablename, policyname from pg_policies
            where schemaname = 'storage' and tablename = 'objects'
              and (coalesce(qual, '') ilike '%vouchers%' or coalesce(with_check, '') ilike '%vouchers%') loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

alter table public.recibos             enable row level security;
alter table public.prestamos           enable row level security;
alter table public.historial           enable row level security;
alter table public.pagos               enable row level security;
alter table public.proveedores         enable row level security;
alter table public.medios_pago         enable row level security;
alter table public.medios_pago_secreto enable row level security;
alter table public.transacciones_pago  enable row level security;
alter table public.preferencias        enable row level security;
alter table public.perfiles            enable row level security;

-- ── 2. Permisos de tabla ───────────────────────────────────────────────────
revoke all on public.recibos, public.prestamos, public.historial, public.pagos, public.proveedores,
              public.medios_pago, public.medios_pago_secreto, public.transacciones_pago,
              public.preferencias, public.perfiles from anon, authenticated;
grant all on public.recibos, public.prestamos, public.historial, public.pagos, public.proveedores,
             public.medios_pago, public.medios_pago_secreto, public.transacciones_pago,
             public.preferencias, public.perfiles to service_role;

grant select on public.recibos, public.prestamos, public.historial, public.pagos, public.proveedores,
                public.medios_pago, public.transacciones_pago, public.preferencias, public.perfiles to authenticated;

-- Escritura directa (CRUD sencillo). estado, pago, anulaciones, prestamo_id y cuota NO se pueden escribir desde el cliente.
grant insert (id, tipo, empresa, codigo, fecha_limite, monto, igv, concepto, proveedor_id, titular) on public.recibos to authenticated;
grant update (tipo, empresa, codigo, fecha_limite, monto, igv, concepto, proveedor_id, titular)     on public.recibos to authenticated;
grant delete on public.recibos to authenticated;
grant insert (nombre, destino, celular, referencia) on public.proveedores to authenticated;
grant update (nombre, destino, celular, referencia, activo) on public.proveedores to authenticated;
grant insert (alias, tipo, marca, ultimos4, referencia, estado, predeterminado) on public.medios_pago to authenticated;
grant update (alias, tipo, marca, ultimos4, referencia, estado, predeterminado) on public.medios_pago to authenticated;
grant update (correo_reportes, notificaciones, hora_aviso) on public.preferencias to authenticated;

-- ── 3. Políticas (rol_actual() lee el rol vigente en auth.users, ver 0002) ──
-- Lectura: ambos roles. Sin rol asignado (o cuenta bloqueada) no se ve nada.
create policy recibos_leer      on public.recibos            for select to authenticated using ((select public.rol_actual()) in ('gerente','asistente'));
create policy prestamos_leer    on public.prestamos          for select to authenticated using ((select public.rol_actual()) in ('gerente','asistente'));
create policy pagos_leer        on public.pagos              for select to authenticated using ((select public.rol_actual()) in ('gerente','asistente'));
create policy proveedores_leer  on public.proveedores        for select to authenticated using ((select public.rol_actual()) in ('gerente','asistente'));
create policy transacciones_leer on public.transacciones_pago for select to authenticated using ((select public.rol_actual()) in ('gerente','asistente'));
create policy perfiles_leer     on public.perfiles           for select to authenticated using ((select public.rol_actual()) in ('gerente','asistente'));
-- Auditoría y preferencias: solo el gerente
create policy historial_leer     on public.historial   for select to authenticated using ((select public.rol_actual()) = 'gerente');
create policy preferencias_leer  on public.preferencias for select to authenticated using ((select public.rol_actual()) = 'gerente');
create policy preferencias_editar on public.preferencias for update to authenticated
  using ((select public.rol_actual()) = 'gerente') with check ((select public.rol_actual()) = 'gerente');
-- Medios de pago: el gerente los ve todos y los administra; el asistente solo ve los activos (para elegir uno)
create policy medios_leer_gerente   on public.medios_pago for select to authenticated using ((select public.rol_actual()) = 'gerente');
create policy medios_leer_asistente on public.medios_pago for select to authenticated using ((select public.rol_actual()) = 'asistente' and estado = 'activo');
create policy medios_crear  on public.medios_pago for insert to authenticated with check ((select public.rol_actual()) = 'gerente');
create policy medios_editar on public.medios_pago for update to authenticated
  using ((select public.rol_actual()) = 'gerente') with check ((select public.rol_actual()) = 'gerente');
-- medios_pago_secreto: sin políticas y sin permisos = solo la llave de servicio (servidor)

-- Obligaciones: las crea y edita el asistente; las cuotas de préstamo solo por las funciones; sin cambios
-- mientras haya un pago en proceso; se elimina solo lo pendiente (la FK de pagos/transacciones lo impide si hay rastro)
create policy recibos_crear on public.recibos for insert to authenticated
  with check ((select public.rol_actual()) = 'asistente' and estado = 'Pendiente' and prestamo_id is null and tipo <> 'Préstamo');
create policy recibos_editar on public.recibos for update to authenticated
  using ((select public.rol_actual()) = 'asistente' and estado = 'Pendiente' and prestamo_id is null
         and not exists (select 1 from public.transacciones_pago t where t.recibo_id = recibos.id and t.estado in ('creada','procesando','incierta')))
  with check ((select public.rol_actual()) = 'asistente' and estado = 'Pendiente' and prestamo_id is null);
create policy recibos_eliminar on public.recibos for delete to authenticated
  using ((select public.rol_actual()) = 'asistente' and estado = 'Pendiente' and prestamo_id is null);
-- Proveedores: el asistente los gestiona (no se borran: se desactivan)
create policy proveedores_crear  on public.proveedores for insert to authenticated with check ((select public.rol_actual()) = 'asistente');
create policy proveedores_editar on public.proveedores for update to authenticated
  using ((select public.rol_actual()) = 'asistente') with check ((select public.rol_actual()) = 'asistente');
-- prestamos, pagos, transacciones_pago, historial, perfiles: sin escritura directa (funciones o servidor)

-- ── 4. Comprobantes: bucket PRIVADO, tipos y tamaño limitados ──────────────
-- Límite propuesto: 10 MB por archivo. La app ya reduce las fotos antes de subirlas; el tope existe sobre todo
-- para los PDF (que no se recomprimen) y como freno ante archivos enormes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('vouchers', 'vouchers', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = 10485760,
      allowed_mime_types = array['application/pdf','image/jpeg','image/png','image/webp'];

-- Ver: ambos roles (el acceso real es por URL firmada de corta duración, ver docs). Subir: solo el asistente y solo
-- con nombre UUID + extensión permitida. NO hay políticas de update ni delete: un comprobante subido es inmutable;
-- la limpieza de huérfanos la hace el servidor con la llave de servicio.
create policy vouchers_ver on storage.objects for select to authenticated
  using (bucket_id = 'vouchers' and (select public.rol_actual()) in ('gerente','asistente'));
create policy vouchers_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'vouchers' and (select public.rol_actual()) = 'asistente'
              and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png|webp)$');

-- ── 5. reportes_enviados (existe en la base real pero NO en este repositorio) ─
-- Si existe, se le quitan las políticas abiertas: queda accesible solo con llave de servicio, que es como la usa
-- el servidor. Su estructura la define la rama de reportes; aquí solo se cierra el acceso.
do $$
declare p record;
begin
  if to_regclass('public.reportes_enviados') is not null then
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'reportes_enviados' loop
      execute format('drop policy %I on public.reportes_enviados', p.policyname);
    end loop;
    alter table public.reportes_enviados enable row level security;
    revoke all on public.reportes_enviados from anon, authenticated;
    grant all on public.reportes_enviados to service_role;
  end if;
end $$;
