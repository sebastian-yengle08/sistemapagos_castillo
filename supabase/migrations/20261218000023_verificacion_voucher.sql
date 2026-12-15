-- Lectura automática del voucher (OCR en el navegador): se guarda el resultado de la comparación
-- entre el comprobante y los datos del pago. Es informativo: 'coincide', 'discrepancia' (el usuario
-- confirmó pese a la advertencia) o 'sin_lectura' (no se pudo leer). NULL en pagos anteriores o por pasarela.
alter table public.pagos add column if not exists verificacion_ocr text
  check (verificacion_ocr is null or verificacion_ocr in ('coincide','discrepancia','sin_lectura'));

-- registrar_pago recibe un parámetro opcional nuevo. Se elimina la firma anterior para no dejar una sobrecarga ambigua.
drop function if exists public.registrar_pago(text, numeric, date, text, text, text);

create or replace function public.registrar_pago(
  p_recibo_id text, p_interes numeric, p_fecha date, p_medio text,
  p_comprobante_path text, p_comprobante_hash text,
  p_verificacion_ocr text default null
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

  if p_verificacion_ocr is not null and p_verificacion_ocr not in ('coincide','discrepancia','sin_lectura') then
    raise exception 'verificacion_invalida' using hint = 'El resultado de la lectura del voucher no es válido.';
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
  insert into public.pagos (recibo_id, monto, interes, fecha, medio, origen, comprobante_path, comprobante_hash, verificacion_ocr, registrado_por)
  values (v_rec.id, round(v_rec.monto + v_interes, 2), v_interes, p_fecha, btrim(p_medio), 'manual', p_comprobante_path, p_comprobante_hash, p_verificacion_ocr, auth.uid())
  returning id into v_id;
  update public.recibos set estado = 'Pagado' where id = v_rec.id;
  return v_id;
end $$;


revoke all on function public.registrar_pago(text, numeric, date, text, text, text, text) from public, anon;
grant execute on function public.registrar_pago(text, numeric, date, text, text, text, text) to authenticated;
