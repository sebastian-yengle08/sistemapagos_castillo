-- Límite operativo interno; no garantiza vigencia ni liberación por el proveedor.
alter table public.transacciones_pago add column if not exists directo_limite_minutos integer;

create or replace function public.directo_reservar_configurado(p_recibo text, p_proveedor uuid, p_collector text, p_actor uuid, p_entorno text, p_limite numeric, p_minutos integer)
returns public.transacciones_pago language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare r public.recibos%rowtype; t public.transacciones_pago%rowtype; k uuid := gen_random_uuid();
begin
  if not exists (select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'='gerente' and deleted_at is null and (banned_until is null or banned_until <= now())) then raise exception 'solo_gerente' using errcode='42501'; end if;
  if p_proveedor is null or p_collector is null or p_collector !~ '^[1-9][0-9]{0,19}$' then raise exception 'proveedor_invalido'; end if;
  if p_entorno not in ('sandbox','produccion') or p_entorno is null or p_limite is null or p_limite <= 0 or p_minutos is null or p_minutos < 1 or p_minutos > 7200 then raise exception 'configuracion_invalida'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',p_actor,'role','authenticated')::text, true);
  select * into r from public.recibos where id=p_recibo for update;
  if not found or r.estado='Pagado' or r.cancelado_en is not null or exists(select 1 from public.pagos where recibo_id=p_recibo and anulado_en is null) then raise exception 'obligacion_no_disponible'; end if;
  if r.monto <= 0 or r.monto > p_limite then raise exception 'limite_excedido'; end if;
  if r.tipo is distinct from 'Proveedor' then raise exception 'categoria_no_admitida'; end if;
  if r.prestamo_id is not null then raise exception 'prestamo_no_admitido'; end if;
  if r.proveedor_id is distinct from p_proveedor or not exists(select 1 from public.proveedores where id=p_proveedor and activo) then raise exception 'proveedor_no_habilitado'; end if;
  if exists(select 1 from public.transacciones_pago where recibo_id=p_recibo and estado in ('creada','procesando','incierta')) then raise exception 'pago_en_proceso'; end if;
  insert into public.transacciones_pago(recibo_id, proveedor_id, iniciada_por, monto, moneda, idempotency_key, pasarela, referencia_externa, estado, directo_fase, entorno, collector_esperado, operacion_tipo, operacion_key, operacion_por, operacion_inicio, directo_limite_minutos)
  values (r.id, p_proveedor, p_actor, r.monto, 'PEN', k::text, 'mercadopago_directo', gen_random_uuid()::text, 'procesando', 'autorizando', p_entorno, p_collector, 'reserva', k, p_actor, now(), p_minutos) returning * into t;
  return t;
end $$;


create or replace function public.directo_aplicar(p_id uuid, p_key uuid, p_evidencia jsonb, p_actor uuid)
returns public.transacciones_pago language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t public.transacciones_pago%rowtype; r public.recibos%rowtype; v_estado text; v_detalle text; v_captured boolean; v_phase text;
begin
  if not exists (select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol' in ('gerente','asistente') and deleted_at is null and (banned_until is null or banned_until <= now())) then raise exception 'rol_invalido' using errcode='42501'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',p_actor,'role','authenticated')::text, true);
  select recibo_id into t.recibo_id from public.transacciones_pago where id=p_id and pasarela='mercadopago_directo';
  if not found then raise exception 'transaccion_inexistente'; end if;
  select * into r from public.recibos where id=t.recibo_id for update;
  select * into t from public.transacciones_pago where id=p_id for update;
  if p_key is null or t.operacion_key is distinct from p_key then raise exception 'operacion_obsoleta'; end if;
  if t.estado='aprobada' then return t; end if;
  if t.estado not in ('procesando','incierta') then raise exception 'operacion_finalizada'; end if;
  if p_evidencia->>'id' is null or p_evidencia->>'id' !~ '^[1-9][0-9]{0,19}$' or (t.payment_id is not null and t.payment_id <> p_evidencia->>'id') or
    p_evidencia->>'collector_id' is distinct from t.collector_esperado or p_evidencia->>'external_reference' is distinct from t.referencia_externa or
    p_evidencia->>'transaction_amount' is null or (p_evidencia->>'transaction_amount')::numeric <> t.monto or
    p_evidencia->>'currency_id' is distinct from 'PEN' or (t.entorno not in ('sandbox','produccion') or t.entorno is null or p_evidencia->'live_mode' is distinct from to_jsonb(t.entorno='produccion')) or
    r.monto <> t.monto or r.proveedor_id is distinct from t.proveedor_id then raise exception 'evidencia_invalida'; end if;
  v_estado := p_evidencia->>'status'; v_detalle := p_evidencia->>'status_detail';
  v_captured := case when p_evidencia->'captured'='true'::jsonb then true when p_evidencia->'captured'='false'::jsonb then false else null end;
  v_phase := 'incierta';
  if v_estado='authorized' and v_detalle='pending_capture' and v_captured=false and t.operacion_tipo='reserva' then
    if p_evidencia->>'date_created' is not null then
      t.vence_en := (p_evidencia->>'date_created')::timestamptz + make_interval(mins => coalesce(t.directo_limite_minutos,7200));
      v_phase := case when t.vence_en > now() then 'autorizada' else 'vencida' end;
    end if;
  elsif v_estado='approved' and v_detalle='accredited' and v_captured=true and t.operacion_tipo='captura' then
    if r.cancelado_en is not null or r.estado='Pagado' or exists(select 1 from public.pagos where recibo_id=r.id and anulado_en is null) then raise exception 'obligacion_no_disponible'; end if;
    if p_evidencia->>'date_approved' is null then raise exception 'fecha_invalida'; end if;
    insert into public.pagos(recibo_id,monto,interes,fecha,medio,origen,transaccion_id,registrado_por)
    values (r.id,t.monto,0,((p_evidencia->>'date_approved')::timestamptz at time zone 'America/Lima')::date,'Mercado Pago','pasarela',t.id,t.operacion_por);
    update public.recibos set estado='Pagado' where id=r.id;
    v_phase := 'confirmada';
  elsif v_estado='cancelled' and v_captured=false then v_phase := case when v_detalle='expired' then 'vencida_confirmada' else 'cancelada' end;
  elsif v_estado='rejected' and v_captured=false then v_phase := 'rechazada';
  end if;
  update public.transacciones_pago set payment_id=p_evidencia->>'id', collector_observado=p_evidencia->>'collector_id',
    proveedor_estado=left(regexp_replace(coalesce(v_estado,''),'[^a-z_]','','g'),60), proveedor_detalle=left(regexp_replace(coalesce(v_detalle,''),'[^a-z_]','','g'),80),
    captured=v_captured, verificada_en=now(), vence_en=t.vence_en, directo_fase=v_phase,
    estado=case when v_phase='confirmada' then 'aprobada' when v_phase='rechazada' then 'rechazada' when v_phase in ('cancelada','vencida_confirmada') then 'fallida' when v_phase='incierta' then 'incierta' else 'procesando' end,
    confirmada_en=case when v_phase='confirmada' then now() else confirmada_en end,
    request_id=coalesce(case when p_evidencia->>'request_id' ~ '^[a-fA-F0-9-]{8,64}$' then p_evidencia->>'request_id' end,request_id),
    tarjeta_ultimos4=case when p_evidencia->>'ultimos4' ~ '^[0-9]{4}$' then p_evidencia->>'ultimos4' end, actualizada_en=now()
  where id=t.id returning * into t;
  return t;
end $$;


revoke all on function public.directo_reservar_configurado(text,uuid,text,uuid,text,numeric,integer) from public, anon, authenticated;
grant execute on function public.directo_reservar_configurado(text,uuid,text,uuid,text,numeric,integer) to service_role;

-- El límite interno impide capturar, pero no impide solicitar la liberación.
create or replace function public.directo_iniciar(p_id uuid, p_tipo text, p_actor uuid)
returns public.transacciones_pago language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare t public.transacciones_pago%rowtype; r public.recibos%rowtype; v_role text; v_recibo text;
begin
  v_role := case p_tipo when 'captura' then 'asistente' when 'cancelacion' then 'gerente' end;
  if v_role is null or not exists (select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'=v_role and deleted_at is null and (banned_until is null or banned_until <= now())) then raise exception 'rol_invalido' using errcode='42501'; end if;
  perform set_config('request.jwt.claims', jsonb_build_object('sub',p_actor,'role','authenticated')::text, true);
  select recibo_id into v_recibo from public.transacciones_pago where id=p_id and pasarela='mercadopago_directo';
  if not found then raise exception 'operacion_no_disponible'; end if;
  select * into r from public.recibos where id=v_recibo for update;
  select * into t from public.transacciones_pago where id=p_id and pasarela='mercadopago_directo' for update;
  if not found or t.payment_id is null or t.vence_en is null or
    (p_tipo='captura' and (t.directo_fase is distinct from 'autorizada' or t.vence_en <= now())) or
    (p_tipo='cancelacion' and (t.directo_fase is null or t.directo_fase not in ('autorizada','vencida'))) then raise exception 'operacion_no_disponible'; end if;
  if p_tipo='captura' and r.tipo is distinct from 'Proveedor' then raise exception 'categoria_no_admitida'; end if;
  update public.transacciones_pago set directo_fase=case p_tipo when 'captura' then 'capturando' else 'cancelando' end,
    operacion_tipo=p_tipo, operacion_key=gen_random_uuid(), operacion_por=p_actor, operacion_inicio=now(), actualizada_en=now()
    where id=p_id returning * into t;
  return t;
end $$;
