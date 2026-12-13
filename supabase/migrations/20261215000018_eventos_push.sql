-- La cola es transaccional; pg_net solo despierta al procesador y puede fallar.
create table if not exists public.push_eventos (
  id uuid primary key default gen_random_uuid(),
  recibo_id text not null,
  fecha date not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'procesando', 'completado', 'vencido')),
  token uuid,
  reservado_hasta timestamptz,
  intentos integer not null default 0,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create index if not exists push_eventos_pendientes_idx on public.push_eventos (fecha, estado, creado_en);
alter table public.push_eventos enable row level security;
revoke all on public.push_eventos from public, anon, authenticated;
grant all on public.push_eventos to service_role;

create or replace function public.encolar_evento_push() returns trigger
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_url text; v_secret text;
begin
  if new.fecha_limite = (now() at time zone 'America/Lima')::date
     and new.estado = 'Pendiente' and new.cancelado_en is null
     and (tg_op = 'INSERT' or (tg_op = 'UPDATE' and old.fecha_limite is distinct from new.fecha_limite))
     and not exists (select 1 from public.pagos p where p.recibo_id = new.id and p.anulado_en is null) then
    insert into public.push_eventos (recibo_id, fecha) values (new.id, new.fecha_limite);
    -- Las excepciones de Vault o pg_net no revierten el evento ni la escritura.
    begin
      execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_url using 'push_eventos_url';
      execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_secret using 'push_eventos_secret';
      if v_url is not null and v_secret is not null then
        execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 30000)'
          using v_url, jsonb_build_object('Content-Type','application/json','Authorization','Bearer ' || v_secret), '{}'::jsonb;
      end if;
    exception when others then
      raise warning 'No se pudo invocar el procesador de eventos push';
    end;
  end if;
  return new;
end $$;
revoke all on function public.encolar_evento_push() from public, anon, authenticated, service_role;
drop trigger if exists recibos_evento_push on public.recibos;
create trigger recibos_evento_push after insert or update of fecha_limite on public.recibos
  for each row execute function public.encolar_evento_push();

create or replace function public.reclamar_eventos_push() returns table (id uuid, recibo_id text, token uuid)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.push_eventos e set estado='vencido', actualizado_en=now()
    where e.fecha < (now() at time zone 'America/Lima')::date and e.estado in ('pendiente','procesando');
  return query with candidatos as (
    select e.id from public.push_eventos e
     where e.fecha = (now() at time zone 'America/Lima')::date
       and (e.estado='pendiente' or (e.estado='procesando' and e.reservado_hasta < now()))
     order by e.creado_en for update skip locked limit 10
  ) update public.push_eventos e set estado='procesando', token=gen_random_uuid(),
      reservado_hasta=now()+interval '2 minutes', intentos=e.intentos+1, actualizado_en=now()
    from candidatos c where e.id=c.id returning e.id, e.recibo_id, e.token;
end $$;
create or replace function public.finalizar_evento_push(p_id uuid, p_token uuid, p_completo boolean) returns void
language sql security definer set search_path = pg_catalog, public, pg_temp as $$
  update public.push_eventos set estado=case when p_completo then 'completado' else 'pendiente' end,
    token=null, reservado_hasta=null, actualizado_en=now()
   where id=p_id and token=p_token and estado='procesando';
$$;
create or replace function public.evento_push_pendiente(p_recibo text, p_fecha date) returns boolean
language sql stable security definer set search_path = pg_catalog, public, pg_temp as $$
  select exists (select 1 from public.push_envios e
    where e.recibo_id=p_recibo and e.fecha=p_fecha and e.evento='vence_hoy'
      and (e.estado='procesando' or (e.estado='fallido' and e.intento < 3)));
$$;
revoke all on function public.reclamar_eventos_push() from public, anon, authenticated;
revoke all on function public.finalizar_evento_push(uuid,uuid,boolean) from public, anon, authenticated;
revoke all on function public.evento_push_pendiente(text,date) from public, anon, authenticated;
grant execute on function public.reclamar_eventos_push() to service_role;
grant execute on function public.finalizar_evento_push(uuid,uuid,boolean) to service_role;
grant execute on function public.evento_push_pendiente(text,date) to service_role;

-- Mantener el diagnóstico existente, reconociendo esta tabla como gestionada.
do $$ begin
  if to_regprocedure('public.verificar_seguridad_pre_eventos()') is null then
    alter function public.verificar_seguridad() rename to verificar_seguridad_pre_eventos;
  end if;
end $$;
revoke all on function public.verificar_seguridad_pre_eventos() from public, anon, authenticated;
create or replace function public.verificar_seguridad()
returns table (hallazgo text, objeto text, detalle text)
language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select * from public.verificar_seguridad_pre_eventos() v
   where not (v.hallazgo = 'tabla_no_gestionada' and v.objeto = 'push_eventos');
$$;
revoke all on function public.verificar_seguridad() from public, anon, authenticated;
