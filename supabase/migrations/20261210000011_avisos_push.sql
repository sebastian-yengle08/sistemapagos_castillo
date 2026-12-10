-- 0011 · Avisos en el dispositivo (Web Push): suscripciones por usuario, registro de envíos e idempotencia
-- Aditiva y segura de repetir. No borra tablas, columnas ni filas:
--  · push_suscripciones (creada por la rama de avisos o por la migración 8) recibe columnas nuevas. Las filas heredadas
--    quedan SIN confirmar (confirmada_en vacío): no reciben avisos hasta que su dispositivo vuelva a activarlos.
--  · push_envios registra cada aviso (uno por dispositivo, fecha de Lima, evento y obligación) y es la barrera contra
--    duplicados, también ante ejecuciones simultáneas.
-- Ambas tablas: RLS activa, SIN políticas y sin permisos para anon/authenticated. Solo el servidor (llave de servicio)
-- las usa, mediante las funciones de abajo; el servidor valida la sesión y el rol antes de llamarlas, y las funciones
-- vuelven a comprobar el rol vigente en auth.users (defensa en profundidad).
--
-- Estados de push_envios:
--   procesando  reservado por el servidor; plazo de 2 minutos (reservado_hasta)
--   enviado     el servicio push del navegador ACEPTÓ el mensaje (201). No garantiza que el dispositivo lo muestre
--   fallido     rechazado o sin conexión antes de enviar; se puede reintentar (máximo 3 intentos por aviso)
--   expirada    el servicio push respondió 404/410: la suscripción ya no existe y se elimina
--   incierto    no se sabe si salió (conexión cortada o reserva vencida). NUNCA se reintenta solo

-- ── Suscripciones ───────────────────────────────────────────────────────────
alter table public.push_suscripciones add column if not exists id             uuid not null default gen_random_uuid();
alter table public.push_suscripciones add column if not exists confirmada_en  timestamptz;
alter table public.push_suscripciones add column if not exists actualizado_en timestamptz;
alter table public.push_suscripciones add column if not exists ultimo_envio_en timestamptz;
alter table public.push_suscripciones add column if not exists fallos         integer not null default 0;
alter table public.push_suscripciones add column if not exists ultimo_error   text;
create unique index if not exists push_suscripciones_id_idx on public.push_suscripciones (id);
create index if not exists push_suscripciones_usuario_idx on public.push_suscripciones (usuario_id);
alter table public.push_suscripciones drop constraint if exists push_suscripciones_textos_chk;
alter table public.push_suscripciones add constraint push_suscripciones_textos_chk check (
  char_length(endpoint) <= 1024 and (ultimo_error is null or char_length(ultimo_error) <= 40)) not valid;

-- ── Registro de envíos ──────────────────────────────────────────────────────
create table if not exists public.push_envios (
  id               uuid primary key default gen_random_uuid(),
  suscripcion_id   uuid not null,          -- sin FK: el registro sobrevive a la baja del dispositivo
  usuario_id       uuid not null,          -- sin FK: el registro sobrevive a la baja del usuario
  fecha            date not null,          -- día civil en America/Lima
  evento           text not null,
  recibo_id        text,                   -- null en el resumen (más de 3 obligaciones el mismo día)
  estado           text not null default 'procesando',
  intento          integer not null default 1,
  error_codigo     text,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  reservado_hasta  timestamptz,
  enviado_en       timestamptz,
  constraint push_envios_evento_chk check (evento in ('vence_hoy','vence_hoy_resumen')),
  constraint push_envios_recibo_chk check ((evento = 'vence_hoy') = (recibo_id is not null)),
  constraint push_envios_estado_chk check (estado in ('procesando','enviado','fallido','expirada','incierto')),
  constraint push_envios_error_chk  check (error_codigo is null or char_length(error_codigo) <= 40)
);
-- Barrera final: un aviso por dispositivo, día, evento y obligación
create unique index if not exists push_envios_unico_idx
  on public.push_envios (suscripcion_id, fecha, evento, coalesce(recibo_id, ''));
create index if not exists push_envios_fecha_idx on public.push_envios (fecha, estado);

alter table public.push_suscripciones enable row level security;
alter table public.push_envios        enable row level security;
revoke all on public.push_suscripciones, public.push_envios from anon, authenticated;
grant all on public.push_suscripciones, public.push_envios to service_role;

-- verificar_seguridad(): push_envios es una tabla gestionada por este repositorio (misma definición que la migración 7
-- con esa tabla añadida a la lista)
create or replace function public.verificar_seguridad()
returns table (hallazgo text, objeto text, detalle text)
language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select 'tabla_sin_rls', c.relname::text, 'La tabla de public no tiene RLS activado'
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r','p') and not c.relrowsecurity
  union all
  select 'permiso_anon_en_tabla', g.table_name::text, string_agg(distinct g.privilege_type, ', ')
    from information_schema.role_table_grants g
   where g.table_schema = 'public' and g.grantee = 'anon' group by g.table_name
  union all
  select 'politica_permisiva_publica',
         p.schemaname || '.' || p.tablename || ' · ' || p.policyname,
         'roles=' || array_to_string(p.roles, ',') || ' · using=' || coalesce(p.qual, '-')
    from pg_policies p
   where p.permissive = 'PERMISSIVE'
     and ((p.schemaname = 'public') or (p.schemaname = 'storage' and p.tablename = 'objects'))
     and (p.roles && array['public','anon']::name[] or coalesce(p.qual, '') in ('true', '(true)') or coalesce(p.with_check, '') in ('true', '(true)'))
  union all
  select 'politica_storage_sin_bucket', p.policyname::text,
         'No restringe por bucket: aplica también a vouchers · ' || coalesce(p.qual, p.with_check, '-')
    from pg_policies p
   where p.schemaname = 'storage' and p.tablename = 'objects'
     and coalesce(p.qual, '') !~ 'bucket_id' and coalesce(p.with_check, '') !~ 'bucket_id'
  union all
  select 'bucket_publico', b.id::text, 'El bucket es público'
    from storage.buckets b where b.public
  union all
  select 'funcion_ejecutable_por_anon', p.proname::text, 'anon puede ejecutarla'
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
  union all
  select 'tabla_no_gestionada', c.relname::text,
         'No la define este repositorio: revisar RLS, políticas y permisos a mano'
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r','p')
     and c.relname not in ('recibos','prestamos','historial','pagos','proveedores','medios_pago','medios_pago_secreto',
                           'transacciones_pago','preferencias','perfiles','reportes_enviados','push_suscripciones','push_envios')
$$;
revoke all on function public.verificar_seguridad() from public, anon, authenticated;

-- ── Funciones (solo service_role) ───────────────────────────────────────────

-- Rol vigente de un usuario (misma regla que rol_actual: app_metadata, sin bloqueo ni baja). null si no tiene acceso.
create or replace function public.rol_push(p_usuario uuid)
returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select u.raw_app_meta_data ->> 'rol'
    from auth.users u
   where u.id = p_usuario
     and u.raw_app_meta_data ->> 'rol' in ('gerente','asistente')
     and (u.banned_until is null or u.banned_until <= now())
     and u.deleted_at is null
$$;

-- Registra (o renueva) la suscripción de un dispositivo para el usuario. Queda SIN confirmar hasta que el servidor
-- entregue el aviso de prueba. Una suscripción de otra cuenta no se reasigna: el navegador debe crear una nueva.
create or replace function public.registrar_suscripcion_push(p_usuario uuid, p_endpoint text, p_p256dh text, p_auth text)
returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_rol text := public.rol_push(p_usuario);
  v_id uuid;
  v_dueno uuid;
begin
  if v_rol is null then
    raise exception 'sin_acceso' using errcode = '42501';
  end if;
  if p_endpoint is null or char_length(p_endpoint) > 1024 or p_endpoint !~ '^https://'
     or p_p256dh is null or p_p256dh !~ '^[A-Za-z0-9_-]{86,88}$'
     or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{21,24}$' then
    raise exception 'suscripcion_invalida' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.push_suscripciones:' || p_usuario::text));

  select s.usuario_id into v_dueno from public.push_suscripciones s where s.endpoint = p_endpoint for update;
  if found and v_dueno is not null and v_dueno <> p_usuario then
    raise exception 'suscripcion_ajena' using errcode = '42501';
  end if;
  if not found and (select count(*) from public.push_suscripciones s where s.usuario_id = p_usuario) >= 10 then
    raise exception 'limite_dispositivos' using errcode = '54000';
  end if;

  insert into public.push_suscripciones (endpoint, datos, usuario_id, rol, confirmada_en, actualizado_en, fallos, ultimo_error)
  values (p_endpoint, jsonb_build_object('endpoint', p_endpoint, 'keys', jsonb_build_object('p256dh', p_p256dh, 'auth', p_auth)),
          p_usuario, v_rol, null, now(), 0, null)
  on conflict (endpoint) do update
     set datos = excluded.datos, usuario_id = excluded.usuario_id, rol = excluded.rol,
         confirmada_en = case when push_suscripciones.datos = excluded.datos and push_suscripciones.usuario_id = excluded.usuario_id
                              then push_suscripciones.confirmada_en end,
         actualizado_en = now(), fallos = 0, ultimo_error = null
  returning push_suscripciones.id into v_id;
  return v_id;
end $$;

-- Marca la suscripción como confirmada (el servicio push aceptó el aviso de prueba)
create or replace function public.confirmar_suscripcion_push(p_id uuid, p_usuario uuid)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.push_suscripciones
     set confirmada_en = now(), actualizado_en = now(), ultimo_envio_en = now(), fallos = 0, ultimo_error = null
   where id = p_id and usuario_id = p_usuario;
  if not found then
    raise exception 'suscripcion_inexistente' using errcode = 'P0002';
  end if;
end $$;

-- Estado de la suscripción de este dispositivo para el usuario: 'confirmada' | 'pendiente' | 'ajena' | 'inexistente'.
-- Conocer el endpoint equivale a tener el dispositivo (es una URL secreta del navegador).
create or replace function public.estado_suscripcion_push(p_usuario uuid, p_endpoint text)
returns text
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select coalesce((
    select case when s.usuario_id is null then 'inexistente'       -- fila heredada sin dueño: se puede volver a activar
                when s.usuario_id <> p_usuario then 'ajena'
                when s.confirmada_en is null then 'pendiente'
                else 'confirmada' end
      from public.push_suscripciones s where s.endpoint = p_endpoint), 'inexistente')
$$;

-- Quita la suscripción del dispositivo solo si es del usuario. Devuelve true si se eliminó.
create or replace function public.quitar_suscripcion_push(p_usuario uuid, p_endpoint text)
returns boolean
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  delete from public.push_suscripciones where endpoint = p_endpoint and usuario_id = p_usuario;
  return found;
end $$;

-- Retira una suscripción que el servicio push declaró inexistente (404/410) o un aviso de prueba fallido
create or replace function public.retirar_suscripcion_push(p_id uuid)
returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  delete from public.push_suscripciones where id = p_id
$$;

-- Avisos que corresponden HOY (fecha de Lima): por cada dispositivo confirmado de un usuario con acceso vigente,
-- las obligaciones pendientes que vencen ese día. Vacío si el gerente desactivó los avisos en preferencias.
-- Excluye: pagadas (estado o pago vigente), canceladas (incluye cuotas de préstamos cancelados) y otras fechas.
create or replace function public.avisos_push_del_dia(p_fecha date)
returns table (suscripcion_id uuid, usuario_id uuid, endpoint text, p256dh text, auth text, recibo_id text)
language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_fecha is null or p_fecha <> (now() at time zone 'America/Lima')::date then
    raise exception 'fecha_invalida' using errcode = '22023';
  end if;
  return query
  select s.id, s.usuario_id, s.endpoint, s.datos -> 'keys' ->> 'p256dh', s.datos -> 'keys' ->> 'auth', r.id
    from public.push_suscripciones s
    join public.recibos r on r.fecha_limite = p_fecha
   where coalesce((select pr.notificaciones from public.preferencias pr where pr.id = true), false)
     and s.confirmada_en is not null
     and s.usuario_id is not null
     and public.rol_push(s.usuario_id) is not null
     and r.estado = 'Pendiente'
     and r.cancelado_en is null
     and not exists (select 1 from public.pagos p where p.recibo_id = r.id and p.anulado_en is null)
   order by s.id, r.id;
end $$;

-- Reserva atómica de un aviso. Devuelve reservado=false con el motivo si no corresponde enviarlo:
--   ya_registrado (procesando/enviado/expirada/incierto) · intentos_agotados (3 fallidos)
-- Antes de reservar, las reservas vencidas pasan a 'incierto' (el aviso pudo haber salido): no se reintentan solas.
create or replace function public.reservar_aviso_push(p_suscripcion uuid, p_usuario uuid, p_fecha date, p_evento text, p_recibo text default null)
returns table (id uuid, intento integer, reservado boolean, motivo text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_fila public.push_envios%rowtype;
  v_id uuid;
begin
  if p_fecha is null or p_fecha <> (now() at time zone 'America/Lima')::date then
    raise exception 'fecha_invalida' using errcode = '22023';
  end if;
  if p_evento is null or p_evento not in ('vence_hoy','vence_hoy_resumen') or (p_evento = 'vence_hoy') <> (p_recibo is not null) then
    raise exception 'evento_invalido' using errcode = '22023';
  end if;
  if not exists (select 1 from public.push_suscripciones s where s.id = p_suscripcion and s.usuario_id = p_usuario and s.confirmada_en is not null) then
    raise exception 'suscripcion_inexistente' using errcode = 'P0002';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.push_envios'));

  update public.push_envios e
     set estado = 'incierto', error_codigo = 'reserva_vencida', actualizado_en = now(), reservado_hasta = null
   where e.estado = 'procesando' and e.reservado_hasta < now();

  select * into v_fila from public.push_envios e
   where e.suscripcion_id = p_suscripcion and e.fecha = p_fecha and e.evento = p_evento
     and coalesce(e.recibo_id, '') = coalesce(p_recibo, '')
   for update;

  if found then
    if v_fila.estado <> 'fallido' then
      return query select v_fila.id, v_fila.intento, false, 'ya_registrado'::text;
      return;
    end if;
    if v_fila.intento >= 3 then
      return query select v_fila.id, v_fila.intento, false, 'intentos_agotados'::text;
      return;
    end if;
    update public.push_envios e
       set estado = 'procesando', intento = e.intento + 1, error_codigo = null, actualizado_en = now(),
           reservado_hasta = now() + interval '2 minutes'
     where e.id = v_fila.id;
    return query select v_fila.id, v_fila.intento + 1, true, null::text;
    return;
  end if;

  insert into public.push_envios (suscripcion_id, usuario_id, fecha, evento, recibo_id, estado, intento, reservado_hasta)
  values (p_suscripcion, p_usuario, p_fecha, p_evento, p_recibo, 'procesando', 1, now() + interval '2 minutes')
  returning push_envios.id into v_id;
  return query select v_id, 1, true, null::text;
end $$;

-- Cierra una reserva con su resultado. Una reserva vencida (incierta) puede pasar a 'enviado' si la respuesta llega tarde.
-- 'expirada' elimina además la suscripción. Lleva la cuenta de fallos seguidos del dispositivo.
create or replace function public.finalizar_aviso_push(p_id uuid, p_estado text, p_error text default null)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_suscripcion uuid;
begin
  if p_estado is null or p_estado not in ('enviado','fallido','expirada','incierto') then
    raise exception 'estado_invalido' using errcode = '22023';
  end if;
  update public.push_envios
     set estado = p_estado, error_codigo = left(p_error, 40), actualizado_en = now(), reservado_hasta = null,
         enviado_en = case when p_estado = 'enviado' then now() end
   where push_envios.id = p_id
     and (estado = 'procesando' or (estado = 'incierto' and error_codigo = 'reserva_vencida' and p_estado = 'enviado'))
  returning suscripcion_id into v_suscripcion;
  if not found then
    raise exception 'reserva_perdida' using errcode = '55000';
  end if;
  if p_estado = 'expirada' then
    delete from public.push_suscripciones where id = v_suscripcion;
  elsif p_estado = 'enviado' then
    update public.push_suscripciones set ultimo_envio_en = now(), fallos = 0, ultimo_error = null where id = v_suscripcion;
  elsif p_estado = 'fallido' then
    update public.push_suscripciones set fallos = fallos + 1, ultimo_error = left(p_error, 40), actualizado_en = now() where id = v_suscripcion;
  end if;
end $$;

revoke all on function public.rol_push(uuid) from public, anon, authenticated;
revoke all on function public.registrar_suscripcion_push(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.confirmar_suscripcion_push(uuid, uuid) from public, anon, authenticated;
revoke all on function public.estado_suscripcion_push(uuid, text) from public, anon, authenticated;
revoke all on function public.quitar_suscripcion_push(uuid, text) from public, anon, authenticated;
revoke all on function public.retirar_suscripcion_push(uuid) from public, anon, authenticated;
revoke all on function public.avisos_push_del_dia(date) from public, anon, authenticated;
revoke all on function public.reservar_aviso_push(uuid, uuid, date, text, text) from public, anon, authenticated;
revoke all on function public.finalizar_aviso_push(uuid, text, text) from public, anon, authenticated;
grant execute on function public.rol_push(uuid) to service_role;
grant execute on function public.registrar_suscripcion_push(uuid, text, text, text) to service_role;
grant execute on function public.confirmar_suscripcion_push(uuid, uuid) to service_role;
grant execute on function public.estado_suscripcion_push(uuid, text) to service_role;
grant execute on function public.quitar_suscripcion_push(uuid, text) to service_role;
grant execute on function public.retirar_suscripcion_push(uuid) to service_role;
grant execute on function public.avisos_push_del_dia(date) to service_role;
grant execute on function public.reservar_aviso_push(uuid, uuid, date, text, text) to service_role;
grant execute on function public.finalizar_aviso_push(uuid, text, text) to service_role;
