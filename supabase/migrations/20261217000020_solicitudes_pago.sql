-- Solicitudes administrativas separadas de las operaciones financieras.
create table if not exists public.solicitudes_pago (
  id uuid primary key default gen_random_uuid(),
  recibo_id text not null references public.recibos(id) on delete cascade,
  proveedor_id uuid not null references public.proveedores(id),
  solicitada_por uuid not null references auth.users(id),
  monto numeric(12,2) not null check (monto > 0),
  entorno text not null check (entorno in ('sandbox','produccion')),
  collector_esperado text not null check (collector_esperado ~ '^[1-9][0-9]{0,19}$'),
  estado text not null default 'pendiente' check (estado in ('pendiente','procesando','incierta','confirmada','rechazada','rechazada_pago','cancelada')),
  transaccion_id uuid unique references public.transacciones_pago(id),
  decidida_por uuid references auth.users(id),
  creada_en timestamptz not null default now(),
  actualizada_en timestamptz not null default now()
);
create unique index if not exists solicitudes_pago_abierta_idx on public.solicitudes_pago(recibo_id) where estado in ('pendiente','procesando','incierta');
alter table public.solicitudes_pago enable row level security;
revoke all on public.solicitudes_pago from public, anon, authenticated;
grant select on public.solicitudes_pago to service_role;

create or replace function public.directo_solicitar(p_recibo text, p_proveedor uuid, p_collector text, p_actor uuid, p_entorno text, p_limite numeric)
returns public.solicitudes_pago language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare r public.recibos%rowtype; s public.solicitudes_pago%rowtype;
begin
  if not exists(select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'='asistente' and deleted_at is null and (banned_until is null or banned_until<=now())) then raise exception 'rol_invalido'; end if;
  if p_entorno not in ('sandbox','produccion') or p_entorno is null or p_collector is null or p_collector !~ '^[1-9][0-9]{0,19}$' or p_limite is null or p_limite<=0 then raise exception 'configuracion_invalida'; end if;
  select * into r from public.recibos where id=p_recibo for update;
  if not found or r.estado='Pagado' or r.cancelado_en is not null or exists(select 1 from public.pagos where recibo_id=p_recibo and anulado_en is null) then raise exception 'obligacion_no_disponible'; end if;
  if r.monto<=0 or r.monto>p_limite then raise exception 'limite_excedido'; end if;
  if r.tipo is distinct from 'Proveedor' then raise exception 'categoria_no_admitida'; end if;
  if r.prestamo_id is not null then raise exception 'prestamo_no_admitido'; end if;
  if r.proveedor_id is distinct from p_proveedor or not exists(select 1 from public.proveedores where id=p_proveedor and activo) then raise exception 'proveedor_no_habilitado'; end if;
  if exists(select 1 from public.transacciones_pago where recibo_id=p_recibo and estado in ('creada','procesando','incierta')) or exists(select 1 from public.solicitudes_pago where recibo_id=p_recibo and estado in ('pendiente','procesando','incierta')) then raise exception 'pago_en_proceso'; end if;
  insert into public.solicitudes_pago(recibo_id,proveedor_id,solicitada_por,monto,entorno,collector_esperado) values(r.id,p_proveedor,p_actor,r.monto,p_entorno,p_collector) returning * into s;
  return s;
end $$;

create or replace function public.directo_aprobar_solicitud(p_id uuid,p_proveedor uuid,p_collector text,p_actor uuid,p_entorno text,p_limite numeric)
returns public.transacciones_pago language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare r public.recibos%rowtype; s public.solicitudes_pago%rowtype; t public.transacciones_pago%rowtype; k uuid:=gen_random_uuid(); v_recibo text;
begin
  if not exists(select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'='gerente' and deleted_at is null and (banned_until is null or banned_until<=now())) then raise exception 'rol_invalido'; end if;
  if p_entorno not in ('sandbox','produccion') or p_entorno is null or p_collector is null or p_collector !~ '^[1-9][0-9]{0,19}$' or p_limite is null or p_limite<=0 then raise exception 'configuracion_invalida'; end if;
  select recibo_id into v_recibo from public.solicitudes_pago where id=p_id;
  if not found then raise exception 'operacion_no_disponible'; end if;
  select * into r from public.recibos where id=v_recibo for update;
  select * into s from public.solicitudes_pago where id=p_id for update;
  if s.estado<>'pendiente' then raise exception 'operacion_no_disponible'; end if;
  if s.entorno is distinct from p_entorno or s.collector_esperado is distinct from p_collector or s.proveedor_id is distinct from p_proveedor then raise exception 'configuracion_invalida'; end if;
  if r.estado='Pagado' or r.cancelado_en is not null or exists(select 1 from public.pagos where recibo_id=r.id and anulado_en is null) then raise exception 'obligacion_no_disponible'; end if;
  if r.monto is distinct from s.monto or r.monto<=0 or r.monto>p_limite then raise exception 'limite_excedido'; end if;
  if r.tipo is distinct from 'Proveedor' then raise exception 'categoria_no_admitida'; end if;
  if r.prestamo_id is not null then raise exception 'prestamo_no_admitido'; end if;
  if r.proveedor_id is distinct from p_proveedor or not exists(select 1 from public.proveedores where id=p_proveedor and activo) then raise exception 'proveedor_no_habilitado'; end if;
  if exists(select 1 from public.transacciones_pago where recibo_id=r.id and estado in ('creada','procesando','incierta')) then raise exception 'pago_en_proceso'; end if;
  perform set_config('request.jwt.claims',jsonb_build_object('sub',p_actor,'role','authenticated')::text,true);
  insert into public.transacciones_pago(recibo_id,proveedor_id,iniciada_por,monto,moneda,idempotency_key,pasarela,referencia_externa,estado,directo_fase,entorno,collector_esperado,operacion_tipo,operacion_key,operacion_por,operacion_inicio)
  values(r.id,p_proveedor,p_actor,r.monto,'PEN',k::text,'mercadopago_directo',gen_random_uuid()::text,'procesando','capturando',p_entorno,p_collector,'captura',k,p_actor,now()) returning * into t;
  update public.solicitudes_pago set estado='procesando',transaccion_id=t.id,decidida_por=p_actor,actualizada_en=now() where id=s.id;
  return t;
end $$;

create or replace function public.directo_rechazar_solicitud(p_id uuid,p_actor uuid,p_proveedor uuid,p_collector text,p_entorno text)
returns public.solicitudes_pago language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare s public.solicitudes_pago%rowtype; v_recibo text;
begin
  if not exists(select 1 from auth.users where id=p_actor and raw_app_meta_data->>'rol'='gerente' and deleted_at is null and (banned_until is null or banned_until<=now())) then raise exception 'rol_invalido'; end if;
  select recibo_id into v_recibo from public.solicitudes_pago where id=p_id;
  if not found then raise exception 'operacion_no_disponible'; end if;
  perform 1 from public.recibos where id=v_recibo for update;
  update public.solicitudes_pago set estado='rechazada',decidida_por=p_actor,actualizada_en=now() where id=p_id and estado='pendiente' and proveedor_id=p_proveedor and collector_esperado=p_collector and entorno=p_entorno returning * into s;
  if not found then raise exception 'operacion_no_disponible'; end if;
  return s;
end $$;

create or replace function public.directo_proteger_recibo() returns trigger
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  if (new.tipo,new.monto,new.proveedor_id,new.prestamo_id,new.cuota,new.cancelado_en,new.concepto,new.empresa,new.fecha_limite,new.codigo,new.titular,new.igv)
     is distinct from (old.tipo,old.monto,old.proveedor_id,old.prestamo_id,old.cuota,old.cancelado_en,old.concepto,old.empresa,old.fecha_limite,old.codigo,old.titular,old.igv)
     and exists(select 1 from public.transacciones_pago where recibo_id=old.id and estado in ('creada','procesando','incierta')) then
    raise exception 'pago_en_proceso';
  end if;
  return new;
end $$;

-- El registro manual y la edición ya bloquean la fila del recibo.
create or replace function public.directo_cerrar_solicitud_recibo() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  if new.estado='Pagado' or (new.monto,new.proveedor_id,new.tipo,new.prestamo_id,new.cuota,new.cancelado_en,new.concepto,new.empresa,new.fecha_limite,new.codigo,new.titular,new.igv) is distinct from (old.monto,old.proveedor_id,old.tipo,old.prestamo_id,old.cuota,old.cancelado_en,old.concepto,old.empresa,old.fecha_limite,old.codigo,old.titular,old.igv) then
    update public.solicitudes_pago set estado='cancelada',actualizada_en=now() where recibo_id=old.id and estado='pendiente';
  end if;
  return new;
end $$;
drop trigger if exists directo_cerrar_solicitud_recibo on public.recibos;
create trigger directo_cerrar_solicitud_recibo after update on public.recibos for each row execute function public.directo_cerrar_solicitud_recibo();

create or replace function public.directo_actualizar_solicitud() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
  update public.solicitudes_pago set estado=case new.estado when 'aprobada' then 'confirmada' when 'rechazada' then 'rechazada_pago' when 'fallida' then 'rechazada_pago' when 'incierta' then 'incierta' else 'procesando' end,actualizada_en=now()
  where transaccion_id=new.id;
  return new;
end $$;
drop trigger if exists directo_actualizar_solicitud on public.transacciones_pago;
create trigger directo_actualizar_solicitud after update of estado on public.transacciones_pago for each row execute function public.directo_actualizar_solicitud();

revoke all on function public.directo_solicitar(text,uuid,text,uuid,text,numeric), public.directo_aprobar_solicitud(uuid,uuid,text,uuid,text,numeric), public.directo_rechazar_solicitud(uuid,uuid,uuid,text,text), public.directo_cerrar_solicitud_recibo(), public.directo_actualizar_solicitud() from public,anon,authenticated;
grant execute on function public.directo_solicitar(text,uuid,text,uuid,text,numeric), public.directo_aprobar_solicitud(uuid,uuid,text,uuid,text,numeric), public.directo_rechazar_solicitud(uuid,uuid,uuid,text,text) to service_role;
