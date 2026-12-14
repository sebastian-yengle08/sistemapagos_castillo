-- El cron nunca reserva una suscripción pendiente, aun si cambió desde su consulta inicial.
create or replace function public.reservar_vencimientos_programados(p_suscripcion uuid, p_usuario uuid, p_fecha date, p_recibos text[])
returns table (grupo uuid, reservados text[], motivo text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  perform pg_advisory_xact_lock(hashtext('public.push_envios'));
  perform 1 from public.push_suscripciones where id=p_suscripcion and usuario_id=p_usuario and confirmada_en is not null for update;
  if not found then raise exception 'suscripcion_no_confirmada' using errcode='42501'; end if;
  return query select * from public.reservar_vencimientos_activacion(p_suscripcion,p_usuario,p_fecha,p_recibos);
end $$;
revoke all on function public.reservar_vencimientos_programados(uuid,uuid,date,text[]) from public, anon, authenticated;
grant execute on function public.reservar_vencimientos_programados(uuid,uuid,date,text[]) to service_role;
