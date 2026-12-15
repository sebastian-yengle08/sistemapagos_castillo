-- Número de operación del voucher (BCP, Yape, Plin, transferencias…): se guarda normalizado
-- (mayúsculas, sin espacios ni guiones) y no puede repetirse entre pagos vigentes. Es la defensa
-- contra reutilizar un voucher aunque la imagen se recorte o se vuelva a fotografiar.
-- Obligatorio en pagos nuevos salvo medio Efectivo. Los pagos anteriores quedan en NULL.
alter table public.pagos add column if not exists numero_operacion text
  check (numero_operacion is null or numero_operacion ~ '^[A-Z0-9]{4,30}$');
create unique index if not exists pagos_operacion_vigente_idx on public.pagos (numero_operacion)
  where anulado_en is null and numero_operacion is not null;

drop function if exists public.registrar_pago(text, numeric, date, text, text, text, text);

create or replace function public.registrar_pago(
  p_recibo_id text, p_interes numeric, p_fecha date, p_medio text,
  p_comprobante_path text, p_comprobante_hash text,
  p_verificacion_ocr text default null, p_numero_operacion text default null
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
  v_operacion text := nullif(upper(regexp_replace(coalesce(p_numero_operacion, ''), '[[:space:]-]', '', 'g')), '');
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

  if p_verificacion_ocr is not null and p_verificacion_ocr not in ('coincide','discrepancia','sin_lectura') then
    raise exception 'verificacion_invalida' using hint = 'El resultado de la lectura del voucher no es válido.';
  end if;

  -- Número de operación del voucher: obligatorio salvo pagos en efectivo, con formato y sin repetirse.
  if v_operacion is null and btrim(p_medio) <> 'Efectivo' then
    raise exception 'operacion_requerida' using hint = 'Escribe el número de operación del voucher.';
  end if;
  if v_operacion is not null and v_operacion !~ '^[A-Z0-9]{4,30}$' then
    raise exception 'operacion_invalida' using hint = 'El número de operación debe tener de 4 a 30 letras o números.';
  end if;
  if v_operacion is not null then
    select r.empresa || ' (' || r.codigo || ')' into v_otro
      from public.pagos p join public.recibos r on r.id = p.recibo_id
     where p.numero_operacion = v_operacion and p.anulado_en is null limit 1;
    if found then
      raise exception 'operacion_repetida' using hint = format('Este número de operación ya se usó en el pago de %s.', v_otro);
    end if;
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
  insert into public.pagos (recibo_id, monto, interes, fecha, medio, origen, comprobante_path, comprobante_hash, verificacion_ocr, numero_operacion, registrado_por)
  values (v_rec.id, round(v_rec.monto + v_interes, 2), v_interes, p_fecha, btrim(p_medio), 'manual', p_comprobante_path, p_comprobante_hash, p_verificacion_ocr, v_operacion, auth.uid())
  returning id into v_id;
  update public.recibos set estado = 'Pagado' where id = v_rec.id;
  return v_id;
end $$;

-- Al corregir un pago se conservan su número de operación y su lectura del voucher.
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
  insert into public.pagos (recibo_id, monto, interes, fecha, medio, origen, comprobante_path, comprobante_hash, verificacion_ocr, numero_operacion, registrado_por, reemplaza_a)
  values (v_old.recibo_id, v_old.monto, v_old.interes, p_fecha, btrim(p_medio), v_old.origen, v_path, v_hash, v_old.verificacion_ocr, v_old.numero_operacion, auth.uid(), v_old.id)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.registrar_pago(text, numeric, date, text, text, text, text, text) from public, anon;
grant execute on function public.registrar_pago(text, numeric, date, text, text, text, text, text) to authenticated;
