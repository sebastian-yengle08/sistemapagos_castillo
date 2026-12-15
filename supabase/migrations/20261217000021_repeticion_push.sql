-- Aviso repetido cada 10 minutos durante una ventana nocturna (18:00-23:00, America/Lima) para las obligaciones que
-- vencen hoy y siguen sin pagarse. Es ADITIVA: no toca push_envios ni el aviso diario (00011, 00016, 00017, 00018).
--  · push_repeticiones: una fila por dispositivo, obligación y bloque de 10 minutos (barrera contra el doble envío).
--  · reservar_repeticion_push / finalizar_repeticion_push: solo service_role; la reserva vuelve a comprobar rol,
--    dispositivo confirmado, preferencia y elegibilidad de cada obligación (vence hoy, pendiente, sin pago vigente).
--  · invocar_repeticion_push: la llama pg_cron (migración siguiente). Reutiliza los secretos de Vault de 00018.
-- Es segura de repetir. No borra datos.

create table if not exists public.push_repeticiones (
  id               uuid primary key default gen_random_uuid(),
  suscripcion_id   uuid not null,          -- sin FK: el registro sobrevive a la baja del dispositivo
  usuario_id       uuid not null,
  recibo_id        text not null,
  bloque           timestamptz not null,   -- inicio del bloque de 10 minutos
  grupo            uuid not null,
  estado           text not null default 'procesando',
  error_codigo     text,
  creado_en        timestamptz not null default now(),
  actualizado_en   timestamptz not null default now(),
  reservado_hasta  timestamptz,
  constraint push_repeticiones_estado_chk check (estado in ('procesando','enviado','fallido','expirada','incierto')),
  constraint push_repeticiones_error_chk  check (error_codigo is null or char_length(error_codigo) <= 40)
);
create unique index if not exists push_repeticiones_unico_idx on public.push_repeticiones (suscripcion_id, recibo_id, bloque);
create index if not exists push_repeticiones_grupo_idx on public.push_repeticiones (grupo);
create index if not exists push_repeticiones_bloque_idx on public.push_repeticiones (bloque);

alter table public.push_repeticiones enable row level security;
revoke all on public.push_repeticiones from anon, authenticated;
grant all on public.push_repeticiones to service_role;

-- Reserva atómica de un lote para un dispositivo en un bloque. Devuelve solo las obligaciones que siguen elegibles y
-- que no se avisaron ya en ese bloque. Sin reservados = nada que enviar (motivo).
create or replace function public.reservar_repeticion_push(p_suscripcion uuid, p_usuario uuid, p_bloque timestamptz, p_recibos text[])
returns table (grupo uuid, reservados text[], motivo text)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_grupo uuid := gen_random_uuid();
  v_hoy date := (now() at time zone 'America/Lima')::date;
  v_ids text[] := '{}';
  v_hora integer;
begin
  if p_bloque is null or extract(epoch from p_bloque)::bigint % 600 <> 0
     or p_bloque > now() or p_bloque < now() - interval '15 minutes' then
    raise exception 'bloque_invalido' using errcode = '22023';
  end if;
  v_hora := extract(hour from p_bloque at time zone 'America/Lima')::integer;
  if v_hora < 18 or v_hora >= 23 then
    return query select null::uuid, '{}'::text[], 'fuera_de_ventana'::text; return;
  end if;
  if p_recibos is null or cardinality(p_recibos) = 0 or cardinality(p_recibos) > 1000 or array_position(p_recibos, null) is not null then
    raise exception 'recibos_invalidos' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.push_envios'));

  if public.rol_push(p_usuario) is null
     or not exists (select 1 from public.push_suscripciones s where s.id = p_suscripcion and s.usuario_id = p_usuario and s.confirmada_en is not null) then
    raise exception 'suscripcion_no_confirmada' using errcode = '42501';
  end if;
  if not coalesce((select notificaciones from public.preferencias where id = true), false) then
    return query select null::uuid, '{}'::text[], 'avisos_desactivados'::text; return;
  end if;

  update public.push_repeticiones set estado = 'incierto', error_codigo = 'reserva_vencida', actualizado_en = now(), reservado_hasta = null
   where estado = 'procesando' and reservado_hasta < now();

  with elegibles as (
    select distinct r.id from public.recibos r
     where r.id = any (p_recibos) and r.fecha_limite = v_hoy and r.estado = 'Pendiente' and r.cancelado_en is null
       and not exists (select 1 from public.pagos p where p.recibo_id = r.id and p.anulado_en is null)
  ), nuevas as (
    insert into public.push_repeticiones (suscripcion_id, usuario_id, recibo_id, bloque, grupo, reservado_hasta)
    select p_suscripcion, p_usuario, e.id, p_bloque, v_grupo, now() + interval '2 minutes' from elegibles e
    on conflict (suscripcion_id, recibo_id, bloque) do nothing
    returning recibo_id
  )
  select coalesce(array_agg(n.recibo_id order by n.recibo_id), '{}') into v_ids from nuevas n;

  return query select case when cardinality(v_ids) > 0 then v_grupo end, v_ids,
                      case when cardinality(v_ids) = 0 then 'ya_registrado'::text end;
end $$;

-- Cierra el lote con la respuesta del servicio push. 'expirada' elimina el dispositivo; el resto actualiza su contador.
create or replace function public.finalizar_repeticion_push(p_grupo uuid, p_usuario uuid, p_estado text, p_error text default null)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_sus uuid;
begin
  if p_estado is null or p_estado not in ('enviado','fallido','expirada','incierto') then
    raise exception 'estado_invalido' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('public.push_envios'));
  select suscripcion_id into v_sus from public.push_repeticiones where grupo = p_grupo and usuario_id = p_usuario limit 1;
  if v_sus is null or exists (select 1 from public.push_repeticiones where grupo = p_grupo and (usuario_id <> p_usuario or suscripcion_id <> v_sus or estado <> 'procesando')) then
    raise exception 'reserva_perdida' using errcode = '55000';
  end if;
  update public.push_repeticiones
     set estado = p_estado, error_codigo = left(p_error, 40), actualizado_en = now(), reservado_hasta = null
   where grupo = p_grupo;
  if p_estado = 'expirada' then
    delete from public.push_suscripciones where id = v_sus;
  elsif p_estado = 'enviado' then
    update public.push_suscripciones set ultimo_envio_en = now(), fallos = 0, ultimo_error = null where id = v_sus;
  elsif p_estado = 'fallido' then
    update public.push_suscripciones set fallos = fallos + 1, ultimo_error = left(p_error, 40), actualizado_en = now() where id = v_sus;
  end if;
end $$;

revoke all on function public.reservar_repeticion_push(uuid, uuid, timestamptz, text[]) from public, anon, authenticated;
revoke all on function public.finalizar_repeticion_push(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.reservar_repeticion_push(uuid, uuid, timestamptz, text[]) to service_role;
grant execute on function public.finalizar_repeticion_push(uuid, uuid, text, text) to service_role;

-- Invocación HTTP desde la base. Misma convención que 00018: si falta Vault, pg_net o alguno de los secretos, no hace
-- nada y no falla. Deriva la URL de `push_eventos_url` (…/api/avisos-push-eventos → …/api/avisos-push-repeticion) y usa
-- `push_eventos_secret`; no se crea ningún secreto nuevo.
create or replace function public.invocar_repeticion_push()
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_url text; v_secret text; v_destino text;
begin
  begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_url using 'push_eventos_url';
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1 limit 1' into v_secret using 'push_eventos_secret';
    v_destino := replace(v_url, 'avisos-push-eventos', 'avisos-push-repeticion');
    if v_url is not null and v_secret is not null and v_destino <> v_url and v_destino ~ '^https://' then
      execute 'select net.http_post(url := $1, headers := $2, body := $3, timeout_milliseconds := 30000)'
        using v_destino, jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret), '{}'::jsonb;
    end if;
  exception when others then
    raise warning 'invocar_repeticion_push: %', sqlstate;   -- solo el código, nunca la URL ni el secreto
  end;
end $$;
revoke all on function public.invocar_repeticion_push() from public, anon, authenticated;
grant execute on function public.invocar_repeticion_push() to service_role;

-- verificar_seguridad(): la tabla nueva está gestionada por este repositorio (RLS sin políticas, sin permisos de cliente).
-- También se reconoce solicitudes_pago (00020): es de este repositorio y no se había añadido al diagnóstico.
create or replace function public.verificar_seguridad()
returns table (hallazgo text, objeto text, detalle text)
language sql stable set search_path = pg_catalog, public, pg_temp as $$
  select * from public.verificar_seguridad_pre_eventos() v
   where not (v.hallazgo = 'tabla_no_gestionada' and v.objeto in ('push_eventos', 'push_repeticiones', 'solicitudes_pago'));
$$;
revoke all on function public.verificar_seguridad() from public, anon, authenticated;
