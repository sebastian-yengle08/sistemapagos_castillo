-- Cada fila de push_envios sigue representando una obligación. Las filas de un mismo
-- Web Push pueden compartir grupo_aviso; no se crean asociaciones para resúmenes antiguos.
alter table public.push_envios add column if not exists grupo_aviso uuid;
create index if not exists push_envios_grupo_aviso_idx on public.push_envios (grupo_aviso) where grupo_aviso is not null;

-- Mantiene el contrato del cron, pero impide que un resumen heredado solape reservas
-- individuales. Ambas rutas toman el mismo bloqueo transaccional.
do $$ begin
  if to_regprocedure('public.reservar_aviso_anterior(uuid,uuid,date,text,text)') is null then
    alter function public.reservar_aviso_push(uuid,uuid,date,text,text) rename to reservar_aviso_anterior;
  end if;
end $$;
revoke all on function public.reservar_aviso_anterior(uuid,uuid,date,text,text) from public, anon, authenticated, service_role;

create or replace function public.reservar_aviso_push(p_suscripcion uuid, p_usuario uuid, p_fecha date, p_evento text, p_recibo text default null)
returns table (id uuid, intento integer, reservado boolean, motivo text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.push_envios'));
  if exists (select 1 from public.push_envios e where e.suscripcion_id=p_suscripcion and e.fecha=p_fecha
       and e.estado in ('procesando','enviado','incierto')
       and ((p_evento='vence_hoy_resumen' and e.evento='vence_hoy')
         or (p_evento='vence_hoy' and e.evento='vence_hoy_resumen'))) then
    return query select null::uuid, 0, false, 'solapamiento_historico'::text;
    return;
  end if;
  return query select * from public.reservar_aviso_anterior(p_suscripcion,p_usuario,p_fecha,p_evento,p_recibo);
end $$;
revoke all on function public.reservar_aviso_push(uuid,uuid,date,text,text) from public, anon, authenticated;
grant execute on function public.reservar_aviso_push(uuid,uuid,date,text,text) to service_role;

create or replace function public.vencimientos_activacion(p_suscripcion uuid, p_usuario uuid, p_fecha date)
returns table (recibo_id text) language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_fecha is null or p_fecha <> (now() at time zone 'America/Lima')::date then raise exception 'fecha_invalida' using errcode='22023'; end if;
  if public.rol_push(p_usuario) is null or not exists (select 1 from public.push_suscripciones where id=p_suscripcion and usuario_id=p_usuario) then raise exception 'suscripcion_inexistente' using errcode='42501'; end if;
  return query select r.id from public.recibos r
    where coalesce((select notificaciones from public.preferencias where id=true),false)
      and r.fecha_limite=p_fecha and r.estado='Pendiente' and r.cancelado_en is null
      and not exists (select 1 from public.pagos p where p.recibo_id=r.id and p.anulado_en is null)
    order by r.id;
end $$;
revoke all on function public.vencimientos_activacion(uuid,uuid,date) from public, anon, authenticated;
grant execute on function public.vencimientos_activacion(uuid,uuid,date) to service_role;

-- Solo servidor: el usuario y dispositivo se derivan de la sesión y suscripción
-- validada por el endpoint, nunca de una lista de destinatarios del navegador.
create or replace function public.reservar_vencimientos_activacion(p_suscripcion uuid, p_usuario uuid, p_fecha date, p_recibos text[])
returns table (grupo uuid, reservados text[], motivo text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_grupo uuid := gen_random_uuid(); v_recibo text; v_id uuid; v_ids text[] := '{}';
begin
  if p_fecha is null or p_fecha <> (now() at time zone 'America/Lima')::date then raise exception 'fecha_invalida' using errcode='22023'; end if;
  if p_recibos is null or cardinality(p_recibos) = 0 or cardinality(p_recibos) > 1000 or array_position(p_recibos,null) is not null then raise exception 'recibos_invalidos' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('public.push_envios'));
  if public.rol_push(p_usuario) is null or not exists (select 1 from public.push_suscripciones where id=p_suscripcion and usuario_id=p_usuario) then raise exception 'suscripcion_inexistente' using errcode='42501'; end if;
  if not coalesce((select notificaciones from public.preferencias where id=true),false) then return query select null::uuid, '{}'::text[], 'avisos_desactivados'::text; return; end if;
  if exists (select 1 from unnest(p_recibos) x where not exists (select 1 from public.recibos r where r.id=x and r.fecha_limite=p_fecha and r.estado='Pendiente' and r.cancelado_en is null and not exists (select 1 from public.pagos p where p.recibo_id=r.id and p.anulado_en is null))) then raise exception 'recibo_no_elegible' using errcode='22023'; end if;
  if exists (select 1 from public.push_envios e where e.suscripcion_id=p_suscripcion and e.fecha=p_fecha and e.evento='vence_hoy_resumen' and e.estado in ('procesando','enviado','incierto')) then return query select null::uuid, '{}'::text[], 'resumen_historico'::text; return; end if;
  update public.push_envios set estado='incierto', error_codigo='reserva_vencida', actualizado_en=now(), reservado_hasta=null where estado='procesando' and reservado_hasta < now();
  for v_recibo in select distinct unnest(p_recibos) order by 1 loop
    v_id := null;
    insert into public.push_envios (suscripcion_id, usuario_id, fecha, evento, recibo_id, grupo_aviso, reservado_hasta)
    values (p_suscripcion,p_usuario,p_fecha,'vence_hoy',v_recibo,v_grupo,now()+interval '2 minutes')
    on conflict (suscripcion_id, fecha, evento, (coalesce(recibo_id, ''))) do update
      set estado='procesando', intento=push_envios.intento+1, error_codigo=null, actualizado_en=now(), reservado_hasta=now()+interval '2 minutes', grupo_aviso=v_grupo
      where push_envios.estado='fallido' and push_envios.intento < 3
    returning id into v_id;
    if v_id is not null then v_ids := array_append(v_ids,v_recibo); end if;
  end loop;
  return query select case when cardinality(v_ids)>0 then v_grupo end, v_ids, case when cardinality(v_ids)=0 then 'ya_registrado'::text end;
end $$;
revoke all on function public.reservar_vencimientos_activacion(uuid,uuid,date,text[]) from public, anon, authenticated;
grant execute on function public.reservar_vencimientos_activacion(uuid,uuid,date,text[]) to service_role;

-- El servidor llama solo después de conocer la respuesta del proveedor. Si es
-- aceptada, el cierre y la confirmación del dispositivo son una sola transacción.
create or replace function public.finalizar_lote_activacion(p_grupo uuid, p_usuario uuid, p_estado text, p_error text default null)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_sus uuid; v_row record;
begin
  if p_estado is null or p_estado not in ('enviado','fallido','expirada','incierto') then raise exception 'estado_invalido' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtext('public.push_envios'));
  select suscripcion_id into v_sus from public.push_envios where grupo_aviso=p_grupo and usuario_id=p_usuario limit 1;
  if v_sus is null or exists (select 1 from public.push_envios where grupo_aviso=p_grupo and (usuario_id<>p_usuario or suscripcion_id<>v_sus or estado<>'procesando')) then raise exception 'reserva_perdida' using errcode='55000'; end if;
  for v_row in select id from public.push_envios where grupo_aviso=p_grupo loop
    perform public.finalizar_aviso_push(v_row.id,p_estado,p_error);
  end loop;
  if p_estado='enviado' then perform public.confirmar_suscripcion_push(v_sus,p_usuario); end if;
end $$;
revoke all on function public.finalizar_lote_activacion(uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.finalizar_lote_activacion(uuid,uuid,text,text) to service_role;
