-- 0005 · Funciones transaccionales (RPC)
-- Solo las operaciones que el CRUD con RLS no puede proteger por sí solo. Cada una se justifica así:
--   registrar_pago   varias escrituras atómicas (pago + estado del recibo) con el recibo bloqueado (concurrencia),
--                    orden de cuotas, rangos de fecha, importe calculado en servidor, comprobante verificado en Storage.
--   corregir_pago    anula el pago anterior y crea el nuevo en una sola transacción, con rastro (reemplaza_a).
--   crear_prestamo   préstamo + N cuotas atómicos, correlativo sin huecos ni repetidos, detección de préstamo repetido.
--   editar_prestamo  consistencia cuotas ↔ préstamo (cuotas pagadas intactas, fechas y montos de las pendientes).
--   cancelar_prestamo cancelación lógica y auditada, solo sin movimientos financieros (bloquea las cuotas).
-- Todo lo demás (alta/edición de recibos, proveedores, medios de pago, preferencias) es CRUD directo bajo RLS.
-- Las cuatro validan el rol DENTRO de la función (son security definer) y no son ejecutables por anon.
-- Los errores usan un código corto como mensaje (ej. 'cuota_anterior_pendiente') y el texto para la persona en HINT.
-- Es segura de repetir.

create or replace function public.registrar_pago(
  p_recibo_id text, p_interes numeric, p_fecha date, p_medio text,
  p_comprobante_path text, p_comprobante_hash text
) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_rec      public.recibos%rowtype;
  v_hoy      date := (now() at time zone 'America/Lima')::date;
  v_interes  numeric(12,2) := 0;
  v_anterior integer;
  v_min      date;
  v_max      date;
  v_otro     text;
  v_id       uuid;
begin
  if public.rol_actual() is distinct from 'asistente' then
    raise exception 'solo_asistente' using errcode = '42501', hint = 'Solo el asistente puede registrar pagos.';
  end if;

  -- Se bloquea el recibo: dos pagos simultáneos del mismo recibo se serializan
  select * into v_rec from public.recibos where id = p_recibo_id for update;
  if not found then
    raise exception 'recibo_inexistente' using hint = 'Este recibo ya no existe. Actualiza la pantalla.';
  end if;
  if v_rec.cancelado_en is not null then
    raise exception 'obligacion_cancelada' using hint = 'Esta obligación fue cancelada junto con su préstamo.';
  end if;
  if v_rec.estado = 'Pagado' or exists (select 1 from public.pagos where recibo_id = v_rec.id and anulado_en is null) then
    raise exception 'ya_pagado' using hint = 'Este recibo ya figura como pagado (puede haberse pagado desde otro dispositivo).';
  end if;
  if exists (select 1 from public.transacciones_pago where recibo_id = v_rec.id and estado in ('creada','procesando','incierta')) then
    raise exception 'pago_en_proceso' using hint = 'Hay un pago de este recibo en procesamiento. Espera su resultado.';
  end if;

  if p_medio is null or char_length(btrim(p_medio)) not between 1 and 40 then
    raise exception 'medio_invalido' using hint = 'Elige el medio de pago.';
  end if;
  -- Fecha de pago: nunca futura (hora de Lima) y no más de un año antes del vencimiento de la obligación.
  -- No hay fecha mínima fija de calendario: se permiten registros históricos legítimos. Para cuotas de préstamo
  -- además rige el orden entre cuotas vecinas (más abajo).
  if p_fecha is null or p_fecha > v_hoy or p_fecha < (v_rec.fecha_limite - interval '1 year')::date then
    raise exception 'fecha_invalida' using hint = 'La fecha de pago no puede ser futura ni anterior en más de un año al vencimiento del recibo.';
  end if;

  -- Voucher: ruta con el formato permitido, archivo realmente subido y huella bien formada
  if p_comprobante_path is null or p_comprobante_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png|webp)$' then
    raise exception 'comprobante_requerido' using hint = 'Adjunta el voucher del pago.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'vouchers' and o.name = p_comprobante_path) then
    raise exception 'comprobante_no_subido' using hint = 'El voucher no se terminó de subir. Vuelve a adjuntarlo.';
  end if;
  if p_comprobante_hash is not null and p_comprobante_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'huella_invalida' using hint = 'La huella del voucher no es válida.';
  end if;

  if v_rec.prestamo_id is not null then
    -- Las cuotas se pagan en orden
    select min(r.cuota) into v_anterior from public.recibos r
     where r.prestamo_id = v_rec.prestamo_id and r.cuota < v_rec.cuota and r.estado <> 'Pagado';
    if v_anterior is not null then
      raise exception 'cuota_anterior_pendiente' using hint = format('Las cuotas se pagan en orden: primero hay que pagar la cuota %s de este préstamo.', v_anterior);
    end if;
    v_interes := coalesce(p_interes, 0);
    if v_interes < 0 or v_interes > v_rec.monto then
      raise exception 'interes_invalido' using hint = 'La mora o interés debe ser mayor o igual a cero y no puede superar el monto de la cuota.';
    end if;
    -- La fecha no puede ser anterior al pago de la cuota anterior ni posterior al de la siguiente
    select p.fecha into v_min from public.pagos p join public.recibos r on r.id = p.recibo_id
     where r.prestamo_id = v_rec.prestamo_id and r.cuota = v_rec.cuota - 1 and p.anulado_en is null;
    select p.fecha into v_max from public.pagos p join public.recibos r on r.id = p.recibo_id
     where r.prestamo_id = v_rec.prestamo_id and r.cuota = v_rec.cuota + 1 and p.anulado_en is null;
    if (v_min is not null and p_fecha < v_min) or (v_max is not null and p_fecha > v_max) then
      raise exception 'fecha_fuera_de_rango' using hint = 'La fecha de pago debe quedar entre el pago de la cuota anterior y el de la siguiente.';
    end if;
  end if;

  -- Cada pago necesita su propio voucher (ver limitaciones en 0003)
  if p_comprobante_hash is not null then
    select r.empresa || ' (' || r.codigo || ')' into v_otro
      from public.pagos p join public.recibos r on r.id = p.recibo_id
     where p.comprobante_hash = p_comprobante_hash and p.anulado_en is null limit 1;
    if found then
      raise exception 'comprobante_repetido' using hint = format('Esta foto ya se usó en el pago de %s. Cada pago necesita su propio voucher.', v_otro);
    end if;
  end if;

  -- El importe lo calcula el servidor: monto del recibo + mora (solo cuotas de préstamo). El cliente no lo envía.
  insert into public.pagos (recibo_id, monto, interes, fecha, medio, origen, comprobante_path, comprobante_hash, registrado_por)
  values (v_rec.id, round(v_rec.monto + v_interes, 2), v_interes, p_fecha, btrim(p_medio), 'manual', p_comprobante_path, p_comprobante_hash, auth.uid())
  returning id into v_id;
  update public.recibos set estado = 'Pagado' where id = v_rec.id;
  return v_id;
end $$;

create or replace function public.corregir_pago(
  p_pago_id uuid, p_fecha date, p_medio text,
  p_comprobante_path text, p_comprobante_hash text, p_motivo text default null
) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_old    public.pagos%rowtype;
  v_rec    public.recibos%rowtype;
  v_hoy    date := (now() at time zone 'America/Lima')::date;
  v_path   text;
  v_hash   text;
  v_min    date;
  v_max    date;
  v_otro   text;
  v_id     uuid;
begin
  if public.rol_actual() is distinct from 'asistente' then
    raise exception 'solo_asistente' using errcode = '42501', hint = 'Solo el asistente puede corregir pagos.';
  end if;

  select * into v_old from public.pagos where id = p_pago_id for update;
  if not found or v_old.anulado_en is not null then
    raise exception 'pago_no_vigente' using hint = 'Este pago ya no está vigente. Actualiza la pantalla.';
  end if;
  select * into v_rec from public.recibos where id = v_old.recibo_id for update;
  if v_old.origen = 'pasarela' then
    raise exception 'pago_pasarela_no_editable' using hint = 'Un pago hecho por la pasarela no se corrige desde aquí.';
  end if;

  if p_medio is null or char_length(btrim(p_medio)) not between 1 and 40 then
    raise exception 'medio_invalido' using hint = 'Elige el medio de pago.';
  end if;
  -- Fecha de pago: nunca futura (hora de Lima) y no más de un año antes del vencimiento de la obligación.
  -- No hay fecha mínima fija de calendario: se permiten registros históricos legítimos. Para cuotas de préstamo
  -- además rige el orden entre cuotas vecinas (más abajo).
  if p_fecha is null or p_fecha > v_hoy or p_fecha < (v_rec.fecha_limite - interval '1 year')::date then
    raise exception 'fecha_invalida' using hint = 'La fecha de pago no puede ser futura ni anterior en más de un año al vencimiento del recibo.';
  end if;
  -- El rango entre cuotas vecinas solo se revisa si la fecha cambia (permite corregir foto o medio de pagos antiguos)
  if p_fecha <> v_old.fecha and v_rec.prestamo_id is not null then
    select p.fecha into v_min from public.pagos p join public.recibos r on r.id = p.recibo_id
     where r.prestamo_id = v_rec.prestamo_id and r.cuota = v_rec.cuota - 1 and p.anulado_en is null;
    select p.fecha into v_max from public.pagos p join public.recibos r on r.id = p.recibo_id
     where r.prestamo_id = v_rec.prestamo_id and r.cuota = v_rec.cuota + 1 and p.anulado_en is null;
    if (v_min is not null and p_fecha < v_min) or (v_max is not null and p_fecha > v_max) then
      raise exception 'fecha_fuera_de_rango' using hint = 'La fecha de pago debe quedar entre el pago de la cuota anterior y el de la siguiente.';
    end if;
  end if;

  v_path := coalesce(p_comprobante_path, v_old.comprobante_path);
  v_hash := case when p_comprobante_path is not null and p_comprobante_path is distinct from v_old.comprobante_path
                 then p_comprobante_hash else v_old.comprobante_hash end;
  if v_path is distinct from v_old.comprobante_path then
    if v_path !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpe?g|png|webp)$' then
      raise exception 'comprobante_requerido' using hint = 'El voucher no tiene un formato válido.';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'vouchers' and o.name = v_path) then
      raise exception 'comprobante_no_subido' using hint = 'El voucher no se terminó de subir. Vuelve a adjuntarlo.';
    end if;
    if v_hash is not null and v_hash !~ '^[0-9a-f]{64}$' then
      raise exception 'huella_invalida' using hint = 'La huella del voucher no es válida.';
    end if;
    if v_hash is not null and v_hash = v_old.comprobante_hash then
      raise exception 'misma_foto' using hint = 'Esta es la misma foto que ya tiene este pago. Elige una foto distinta.';
    end if;
    if v_hash is not null then
      select r.empresa || ' (' || r.codigo || ')' into v_otro
        from public.pagos p join public.recibos r on r.id = p.recibo_id
       where p.comprobante_hash = v_hash and p.anulado_en is null and p.id <> v_old.id limit 1;
      if found then
        raise exception 'comprobante_repetido' using hint = format('Esta foto ya se usó en el pago de %s. Cada pago necesita su propio voucher.', v_otro);
      end if;
    end if;
  end if;

  -- Sin cambios: no se guarda ni se anota nada
  if p_fecha = v_old.fecha and btrim(p_medio) = v_old.medio and v_path is not distinct from v_old.comprobante_path then
    return v_old.id;
  end if;

  -- El monto y la mora no se modifican. El anterior queda ANULADO (no se borra) y el nuevo lo reemplaza.
  update public.pagos
     set anulado_en = now(), anulado_por = auth.uid(),
         anulado_motivo = coalesce(nullif(btrim(p_motivo), ''), 'Corrección de datos del pago')
   where id = v_old.id;
  insert into public.pagos (recibo_id, monto, interes, fecha, medio, origen, comprobante_path, comprobante_hash, registrado_por, reemplaza_a)
  values (v_old.recibo_id, v_old.monto, v_old.interes, p_fecha, btrim(p_medio), v_old.origen, v_path, v_hash, auth.uid(), v_old.id)
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.crear_prestamo(
  p_entidad text, p_titular text, p_num_cuotas integer, p_monto_cuota numeric, p_primera_fecha date
) returns text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_entidad text := regexp_replace(btrim(coalesce(p_entidad, '')), '\s+', ' ', 'g');
  v_titular text := regexp_replace(btrim(coalesce(p_titular, '')), '\s+', ' ', 'g');
  v_corr    integer;
  v_id      text := 'p_' || replace(gen_random_uuid()::text, '-', '');
  v_base    text;
  n         integer;
begin
  if public.rol_actual() is distinct from 'asistente' then
    raise exception 'solo_asistente' using errcode = '42501', hint = 'Solo el asistente puede registrar préstamos.';
  end if;
  if char_length(v_entidad) not between 3 and 60 then
    raise exception 'entidad_invalida' using hint = 'El nombre del banco debe tener entre 3 y 60 caracteres.';
  end if;
  if char_length(v_titular) not between 1 and 60 then
    raise exception 'titular_invalido' using hint = 'Escribe el nombre del titular (hasta 60 caracteres).';
  end if;
  if p_num_cuotas is null or p_num_cuotas not between 1 and 120 then
    raise exception 'cuotas_invalidas' using hint = 'El número de cuotas debe ser de 1 a 120.';
  end if;
  if p_monto_cuota is null or p_monto_cuota <= 0 or p_monto_cuota * p_num_cuotas > 9999999999.99 then
    raise exception 'monto_invalido' using hint = 'Revisa el monto de la cuota: debe ser mayor a cero y el total no puede superar S/ 9,999,999,999.99.';
  end if;
  if p_primera_fecha is null then
    raise exception 'fecha_invalida' using hint = 'Elige una fecha válida para la primera cuota.';
  end if;

  perform pg_advisory_xact_lock(hashtext('prestamos_correlativo'));
  if exists (
    select 1 from public.prestamos p
     where p.cancelado_en is null and lower(p.entidad) = lower(v_entidad) and p.num_cuotas = p_num_cuotas
       and abs(p.monto_cuota - p_monto_cuota) < 0.005 and p.primera_fecha = p_primera_fecha
  ) then
    raise exception 'prestamo_repetido' using hint = 'Ya existe un préstamo igual (mismo banco, número de cuotas, monto de cuota y fecha de la primera cuota).';
  end if;
  select coalesce(max(correlativo), 0) + 1 into v_corr from public.prestamos;
  v_base := 'PRE-' || lpad(v_corr::text, 4, '0');

  insert into public.prestamos (id, entidad, titular, monto_total, num_cuotas, monto_cuota, primera_fecha, correlativo)
  values (v_id, v_entidad, v_titular, round(p_monto_cuota * p_num_cuotas, 2), p_num_cuotas, round(p_monto_cuota, 2), p_primera_fecha, v_corr);

  for n in 1 .. p_num_cuotas loop
    insert into public.recibos (tipo, empresa, titular, codigo, fecha_limite, monto, estado, prestamo_id, cuota)
    values ('Préstamo', v_entidad, v_titular, v_base || '-C' || n || '/' || p_num_cuotas,
            (p_primera_fecha + make_interval(months => n - 1))::date,   -- mismo día cada mes; si no existe, último día del mes
            round(p_monto_cuota, 2), 'Pendiente', v_id, n);
  end loop;
  return v_id;
end $$;

create or replace function public.editar_prestamo(
  p_id text, p_entidad text, p_titular text, p_monto_cuota numeric, p_fecha_pendiente date
) returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_pre      public.prestamos%rowtype;
  v_entidad  text := regexp_replace(btrim(coalesce(p_entidad, '')), '\s+', ' ', 'g');
  v_titular  text := regexp_replace(btrim(coalesce(p_titular, '')), '\s+', ' ', 'g');
  v_hay_pag  boolean;
  v_cuota1   boolean;
  v_base     integer;
  v_ult_pag  date;
  v_total    numeric(12,2);
begin
  if public.rol_actual() is distinct from 'asistente' then
    raise exception 'solo_asistente' using errcode = '42501', hint = 'Solo el asistente puede editar préstamos.';
  end if;
  select * into v_pre from public.prestamos where id = p_id for update;
  if not found then
    raise exception 'prestamo_inexistente' using hint = 'Este préstamo ya no existe. Actualiza la pantalla.';
  end if;
  if v_pre.cancelado_en is not null then
    raise exception 'prestamo_cancelado' using hint = 'Este préstamo está cancelado y no se puede editar.';
  end if;
  if char_length(v_entidad) not between 3 and 60 then
    raise exception 'entidad_invalida' using hint = 'El nombre del banco debe tener entre 3 y 60 caracteres.';
  end if;
  if char_length(v_titular) > 60 or (v_pre.titular is not null and char_length(v_titular) = 0) then
    raise exception 'titular_invalido' using hint = 'Escribe el nombre del titular (hasta 60 caracteres).';
  end if;
  if p_monto_cuota is null or p_monto_cuota <= 0 or p_monto_cuota * v_pre.num_cuotas > 9999999999.99 then
    raise exception 'monto_invalido' using hint = 'Revisa el monto de la cuota.';
  end if;

  select bool_or(estado = 'Pagado'), coalesce(bool_or(cuota = 1 and estado = 'Pagado'), false),
         min(cuota) filter (where estado <> 'Pagado'),
         max(fecha_limite) filter (where estado = 'Pagado')
    into v_hay_pag, v_cuota1, v_base, v_ult_pag
    from public.recibos where prestamo_id = p_id;

  -- Si ya hay cuotas pagadas, el monto de cada cuota no puede cambiar
  if coalesce(v_hay_pag, false) and abs(p_monto_cuota - v_pre.monto_cuota) > 0.005 then
    raise exception 'cuota_con_pagos' using hint = 'Ya hay cuotas pagadas: el monto de cada cuota no se puede cambiar.';
  end if;

  if v_base is not null then   -- quedan cuotas pendientes: se recalculan fechas y montos
    if p_fecha_pendiente is null then
      raise exception 'fecha_invalida' using hint = 'Elige una fecha válida para la cuota pendiente.';
    end if;
    if v_ult_pag is not null and p_fecha_pendiente < v_ult_pag then
      raise exception 'fecha_anterior_a_pagada' using hint = 'Las cuotas pendientes no pueden vencer antes de la última cuota pagada.';
    end if;
    update public.recibos
       set fecha_limite = (p_fecha_pendiente + make_interval(months => cuota - v_base))::date,
           monto = round(p_monto_cuota, 2)
     where prestamo_id = p_id and estado <> 'Pagado';
  end if;
  update public.recibos set empresa = v_entidad, titular = nullif(v_titular, '') where prestamo_id = p_id;

  select sum(monto) into v_total from public.recibos where prestamo_id = p_id;
  update public.prestamos
     set entidad = v_entidad, titular = nullif(v_titular, ''), monto_total = v_total,
         monto_cuota = case when v_base is not null then round(p_monto_cuota, 2) else monto_cuota end,
         primera_fecha = case when v_base is not null and not v_cuota1 then p_fecha_pendiente else primera_fecha end
   where id = p_id;
end $$;

-- Cancelación LÓGICA de un préstamo: solo si no tiene ningún movimiento financiero (ni pagos, vigentes o anulados, ni
-- transacciones de ningún estado). Un préstamo con historial financiero se conserva siempre. No hay eliminación física.
-- Las cuotas se marcan canceladas (dejan de ser obligaciones pendientes) y todo queda en la auditoría vía el préstamo.
-- No hay refinanciamiento ni reestructuración: eso queda fuera de alcance.
create or replace function public.cancelar_prestamo(p_id text, p_motivo text)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_pre    public.prestamos%rowtype;
  v_motivo text := regexp_replace(btrim(coalesce(p_motivo, '')), '\s+', ' ', 'g');
begin
  if public.rol_actual() is distinct from 'asistente' then
    raise exception 'solo_asistente' using errcode = '42501', hint = 'Solo el asistente puede cancelar préstamos.';
  end if;
  select * into v_pre from public.prestamos where id = p_id for update;
  if not found then
    raise exception 'prestamo_inexistente' using hint = 'Este préstamo ya no existe. Actualiza la pantalla.';
  end if;
  if v_pre.cancelado_en is not null then
    raise exception 'prestamo_cancelado' using hint = 'Este préstamo ya estaba cancelado.';
  end if;
  if char_length(v_motivo) not between 5 and 200 then
    raise exception 'motivo_invalido' using hint = 'Escribe el motivo de la cancelación (de 5 a 200 caracteres).';
  end if;
  -- Se bloquean sus cuotas para que nadie registre un pago mientras se decide
  perform 1 from public.recibos where prestamo_id = p_id for update;
  if exists (select 1 from public.recibos where prestamo_id = p_id and estado = 'Pagado')
     or exists (select 1 from public.pagos p join public.recibos r on r.id = p.recibo_id where r.prestamo_id = p_id)
     or exists (select 1 from public.transacciones_pago t join public.recibos r on r.id = t.recibo_id where r.prestamo_id = p_id) then
    raise exception 'prestamo_con_movimientos' using hint = 'Este préstamo ya tiene pagos o transacciones: se conserva su historial y no se puede cancelar.';
  end if;
  update public.recibos set cancelado_en = now() where prestamo_id = p_id;
  update public.prestamos set cancelado_en = now(), cancelado_por = auth.uid(), cancelado_motivo = v_motivo where id = p_id;
end $$;

-- Permisos de ejecución: nada para anon ni PUBLIC; los usuarios autenticados las llaman y la función valida el rol.
revoke all on function public.registrar_pago(text, numeric, date, text, text, text) from public, anon;
revoke all on function public.corregir_pago(uuid, date, text, text, text, text) from public, anon;
revoke all on function public.crear_prestamo(text, text, integer, numeric, date) from public, anon;
revoke all on function public.editar_prestamo(text, text, text, numeric, date) from public, anon;
grant execute on function public.registrar_pago(text, numeric, date, text, text, text) to authenticated;
grant execute on function public.corregir_pago(uuid, date, text, text, text, text) to authenticated;
grant execute on function public.crear_prestamo(text, text, integer, numeric, date) to authenticated;
grant execute on function public.editar_prestamo(text, text, text, numeric, date) to authenticated;
revoke all on function public.cancelar_prestamo(text, text) from public, anon;
grant execute on function public.cancelar_prestamo(text, text) to authenticated;
