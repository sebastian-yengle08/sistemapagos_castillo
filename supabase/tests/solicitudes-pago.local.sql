begin;
do $$
declare a uuid:=gen_random_uuid(); g uuid:=gen_random_uuid(); p uuid:=gen_random_uuid(); s uuid; t public.transacciones_pago%rowtype; ev jsonb;
begin
  insert into auth.users(id,email,raw_app_meta_data) values (a,a::text||'@example.test','{"rol":"asistente"}'),(g,g::text||'@example.test','{"rol":"gerente"}');
  insert into public.proveedores(id,nombre,destino) values(p,'Solicitud '||p::text,'Otro');
  insert into public.recibos(id,empresa,tipo,codigo,fecha_limite,monto,proveedor_id) values('TEST-SOL-1','Proveedor Test','Proveedor','TEST-SOL-1',current_date,5,p);
  s := (public.directo_solicitar('TEST-SOL-1',p,'456',a,'sandbox',10)).id;
  if exists(select 1 from public.transacciones_pago where recibo_id='TEST-SOL-1') then raise exception 'solicitud_creo_transaccion'; end if;
  begin perform public.directo_solicitar('TEST-SOL-1',p,'456',a,'sandbox',10); raise exception 'duplicado_aceptado'; exception when unique_violation then null; when raise_exception then if sqlerrm <> 'pago_en_proceso' then raise; end if; end;
  t := public.directo_aprobar_solicitud(s,p,'456',g,'sandbox',10);
  if t.estado<>'procesando' or t.operacion_tipo<>'captura' then raise exception 'aprobacion_invalida'; end if;
  begin update public.recibos set concepto='cambio' where id='TEST-SOL-1'; raise exception 'edicion_aceptada'; exception when raise_exception then if sqlerrm <> 'pago_en_proceso' then raise; end if; end;
  begin perform public.directo_aprobar_solicitud(s,p,'456',g,'sandbox',10); raise exception 'doble_aprobacion'; exception when raise_exception then if sqlerrm <> 'operacion_no_disponible' then raise; end if; end;
  ev := jsonb_build_object('id','123','collector_id','456','external_reference',t.referencia_externa,'transaction_amount',5,'currency_id','PEN','live_mode',false,'status','approved','status_detail','accredited','captured',true,'date_approved',now());
  perform public.directo_aplicar(t.id,t.operacion_key,ev,g);
  perform public.directo_aplicar(t.id,t.operacion_key,ev,g);
  if (select count(*) from public.pagos where recibo_id='TEST-SOL-1')<>1 then raise exception 'registro_no_unico'; end if;
  if (select estado from public.solicitudes_pago where id=s)<>'confirmada' then raise exception 'solicitud_no_confirmada'; end if;
  if has_table_privilege('authenticated','public.solicitudes_pago','select') or has_function_privilege('authenticated','public.directo_solicitar(text,uuid,text,uuid,text,numeric)','execute') then raise exception 'permisos_incorrectos'; end if;
  insert into public.recibos(id,empresa,tipo,codigo,fecha_limite,monto,proveedor_id) values('TEST-SOL-2','Proveedor Test','Proveedor','TEST-SOL-2',current_date,5,p);
  s := (public.directo_solicitar('TEST-SOL-2',p,'456',a,'sandbox',10)).id;
  begin perform public.directo_rechazar_solicitud(s,a,p,'456','sandbox'); raise exception 'rol_aceptado'; exception when raise_exception then if sqlerrm <> 'rol_invalido' then raise; end if; end;
  begin perform public.directo_rechazar_solicitud(s,g,p,'999','sandbox'); raise exception 'collector_aceptado'; exception when raise_exception then if sqlerrm <> 'operacion_no_disponible' then raise; end if; end;
  perform public.directo_rechazar_solicitud(s,g,p,'456','sandbox');
  if (select estado from public.solicitudes_pago where id=s)<>'rechazada' then raise exception 'rechazo_invalido'; end if;
  s := (public.directo_solicitar('TEST-SOL-2',p,'456',a,'sandbox',10)).id;
  update public.recibos set titular='Nuevo titular' where id='TEST-SOL-2';
  if (select estado from public.solicitudes_pago where id=s)<>'cancelada' then raise exception 'edicion_no_cierra'; end if;
  s := (public.directo_solicitar('TEST-SOL-2',p,'456',a,'sandbox',10)).id;
  insert into storage.objects(bucket_id,name) values('vouchers','00000000-0000-4000-8000-000000000001.png');
  perform set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  perform public.registrar_pago('TEST-SOL-2',0,current_date,'Visa','00000000-0000-4000-8000-000000000001.png',null);
  if (select estado from public.solicitudes_pago where id=s)<>'cancelada' then raise exception 'pago_manual_no_cierra'; end if;

  insert into public.recibos(id,empresa,tipo,codigo,fecha_limite,monto,proveedor_id)
  values('TEST-SOL-3','Proveedor Test','Proveedor','TEST-SOL-3',current_date,5,p);
  s := (public.directo_solicitar('TEST-SOL-3',p,'456',a,'sandbox',10)).id;
  begin
    perform public.directo_aprobar_solicitud(s,p,'456',a,'sandbox',10);
    raise exception 'asistente_pudo_aprobar';
  exception when raise_exception then if sqlerrm <> 'rol_invalido' then raise; end if;
  end;
  t := public.directo_aprobar_solicitud(s,p,'456',g,'sandbox',10);
  perform public.directo_incierta(t.id,t.operacion_key,'respuesta_incierta',null,g);
  if (select estado from public.solicitudes_pago where id=s) is distinct from 'incierta' then raise exception 'solicitud_no_incierta'; end if;
  begin
    delete from public.recibos where id='TEST-SOL-3';
    raise exception 'eliminacion_aceptada';
  exception when foreign_key_violation then null;
  end;
  begin
    perform public.directo_solicitar('TEST-SOL-3',p,'456',a,'sandbox',10);
    raise exception 'solicitud_incierta_duplicada';
  exception when raise_exception then if sqlerrm <> 'pago_en_proceso' then raise; end if;
  end;
  ev := jsonb_build_object('id','124','collector_id','456','external_reference',t.referencia_externa,
    'transaction_amount',5,'currency_id','PEN','live_mode',true,'status','rejected',
    'status_detail','cc_rejected_insufficient_amount','captured',false);
  begin
    perform public.directo_aplicar(t.id,t.operacion_key,ev,g);
    raise exception 'evidencia_otro_entorno_aceptada';
  exception when raise_exception then if sqlerrm <> 'evidencia_invalida' then raise; end if;
  end;
  perform public.directo_aplicar(t.id,t.operacion_key,jsonb_set(ev,'{live_mode}','false'),g);
  if (select estado from public.solicitudes_pago where id=s) is distinct from 'rechazada_pago' then raise exception 'rechazo_no_reflejado'; end if;
  if exists(select 1 from public.pagos where recibo_id='TEST-SOL-3') then raise exception 'rechazo_registro_pago'; end if;
  if (public.directo_solicitar('TEST-SOL-3',p,'456',a,'sandbox',10)).estado is distinct from 'pendiente' then raise exception 'rechazo_no_libera'; end if;
end $$;
rollback;
