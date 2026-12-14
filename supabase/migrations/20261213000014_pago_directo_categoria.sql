-- Mantener la categoría inmutable mientras existe una operación financiera abierta.
create or replace function public.directo_proteger_recibo() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if (new.tipo, new.monto, new.proveedor_id, new.prestamo_id, new.cancelado_en) is distinct from (old.tipo, old.monto, old.proveedor_id, old.prestamo_id, old.cancelado_en)
     and exists (select 1 from public.transacciones_pago where recibo_id=old.id and estado in ('creada','procesando','incierta')) then
    raise exception 'pago_en_proceso';
  end if;
  return new;
end $$;

create or replace function public.directo_reservar(p_recibo text, p_proveedor uuid, p_collector text, p_actor uuid)
returns public.transacciones_pago language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.recibos%rowtype; t public.transacciones_pago%rowtype; k uuid := gen_random_uuid();
begin
  if not exists (select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'='gerente' and deleted_at is null and (banned_until is null or banned_until <= now())) then raise exception 'solo_gerente' using errcode='42501'; end if;
  if p_proveedor is null or p_collector is null or p_collector !~ '^[1-9][0-9]{0,19}$' then raise exception 'proveedor_invalido'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',p_actor,'role','authenticated')::text, true);
  select * into r from public.recibos where id=p_recibo for update;
  if not found or r.estado='Pagado' or r.cancelado_en is not null or exists(select 1 from public.pagos where recibo_id=p_recibo and anulado_en is null) then raise exception 'obligacion_no_disponible'; end if;
  if r.tipo is distinct from 'Proveedor' then raise exception 'categoria_no_admitida'; end if;
  if r.prestamo_id is not null then raise exception 'prestamo_no_admitido'; end if;
  if r.proveedor_id is distinct from p_proveedor or not exists(select 1 from public.proveedores where id=p_proveedor and activo) then raise exception 'proveedor_no_habilitado'; end if;
  if exists(select 1 from public.transacciones_pago where recibo_id=p_recibo and estado in ('creada','procesando','incierta')) then raise exception 'pago_en_proceso'; end if;
  insert into public.transacciones_pago(recibo_id, proveedor_id, iniciada_por, monto, moneda, idempotency_key, pasarela, referencia_externa, estado, directo_fase, entorno, collector_esperado, operacion_tipo, operacion_key, operacion_por, operacion_inicio)
  values (r.id, p_proveedor, p_actor, r.monto, 'PEN', k::text, 'mercadopago_directo', gen_random_uuid()::text, 'procesando', 'autorizando', 'sandbox', p_collector, 'reserva', k, p_actor, now()) returning * into t;
  return t;
end $$;

create or replace function public.directo_iniciar(p_id uuid, p_tipo text, p_actor uuid)
returns public.transacciones_pago language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t public.transacciones_pago%rowtype; r public.recibos%rowtype; v_role text; v_recibo text;
begin
  v_role := case p_tipo when 'captura' then 'asistente' when 'cancelacion' then 'gerente' end;
  if v_role is null or not exists (select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'=v_role and deleted_at is null and (banned_until is null or banned_until <= now())) then raise exception 'rol_invalido' using errcode='42501'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',p_actor,'role','authenticated')::text, true);
  -- Orden de bloqueo coherente con directo_aplicar: recibo antes de transacción.
  select recibo_id into v_recibo from public.transacciones_pago where id=p_id and pasarela='mercadopago_directo';
  if not found then raise exception 'operacion_no_disponible'; end if;
  select * into r from public.recibos where id=v_recibo for update;
  select * into t from public.transacciones_pago where id=p_id and pasarela='mercadopago_directo' for update;
  if not found or t.directo_fase <> 'autorizada' or t.payment_id is null or t.vence_en is null or t.vence_en <= now() then raise exception 'operacion_no_disponible'; end if;
  -- Cancelar sigue disponible para autorizaciones históricas de otras categorías.
  if p_tipo='captura' and r.tipo is distinct from 'Proveedor' then raise exception 'categoria_no_admitida'; end if;
  update public.transacciones_pago set directo_fase=case p_tipo when 'captura' then 'capturando' else 'cancelando' end,
    operacion_tipo=p_tipo, operacion_key=gen_random_uuid(), operacion_por=p_actor, operacion_inicio=now(), actualizada_en=now()
    where id=p_id returning * into t;
  return t;
end $$;
