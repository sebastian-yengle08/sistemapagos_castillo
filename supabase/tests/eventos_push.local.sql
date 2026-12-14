-- Solo para la instancia Supabase local aislada. No envía Web Push.
begin;
do $$
declare hoy date := (now() at time zone 'America/Lima')::date; v record; n integer;
begin
  perform vault.create_secret('http://127.0.0.1:1/eventos', 'push_eventos_url');
  perform vault.create_secret('secreto-local-sintetico', 'push_eventos_secret');
  insert into public.recibos (id,tipo,empresa,codigo,fecha_limite,monto,estado)
    values ('evento_hoy','Servicio','Prueba','ev-1',hoy,1,'Pendiente'),
           ('evento_futuro','Servicio','Prueba','ev-2',hoy+1,1,'Pendiente'),
           ('evento_pagado','Servicio','Prueba','ev-3',hoy,1,'Pagado');
  insert into public.recibos (id,tipo,empresa,codigo,fecha_limite,monto,estado,cancelado_en)
    values ('evento_cancelado','Servicio','Prueba','ev-4',hoy,1,'Pendiente',now());
  select count(*) into n from public.push_eventos where recibo_id='evento_hoy';
  assert n=1, 'alta hoy';
  select count(*) into n from public.push_eventos where recibo_id in ('evento_futuro','evento_pagado','evento_cancelado');
  assert n=0, 'fechas y pagadas';
  update public.recibos set fecha_limite=hoy where id='evento_futuro';
  update public.recibos set fecha_limite=hoy where id='evento_futuro';
  select count(*) into n from public.push_eventos where recibo_id='evento_futuro';
  assert n=1, 'cambio a hoy y edición sin cambio';
  select * into v from public.reclamar_eventos_push() where recibo_id='evento_hoy';
  assert v.id is not null, 'reclamo';
  assert not exists(select 1 from public.reclamar_eventos_push() where id=v.id), 'reclamo simultáneo';
  perform public.finalizar_evento_push(v.id,gen_random_uuid(),true);
  assert (select estado='procesando' from public.push_eventos where id=v.id), 'token incorrecto';
  perform public.finalizar_evento_push(v.id,v.token,false);
  assert (select estado='pendiente' from public.push_eventos where id=v.id), 'recuperación';
  assert not has_table_privilege('authenticated','public.push_eventos','select'), 'privilegios de tabla';
  assert not has_function_privilege('authenticated','public.reclamar_eventos_push()','execute'), 'privilegios de función';
  assert (select count(*) >= 2 from net.http_request_queue), 'peticiones HTTP encoladas';
end $$;
rollback;
