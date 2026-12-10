-- 0010 · Reporte mensual automático por correo: estados de envío, idempotencia y reserva atómica
-- Aditiva y segura de repetir. No borra ni reescribe filas históricas de reportes_enviados:
--  · Las filas heredadas quedan como 'enviado' (el código anterior solo registraba después de que Gmail aceptaba).
--  · Si ya hubiera envíos automáticos repetidos del mismo mes, se marcan con duplicado_historico = true (no se borran)
--    para que el índice único parcial se pueda crear.
--
-- Estados:
--   procesando        reservado por el servidor; tiene un plazo (reservado_hasta)
--   enviado           el servidor SMTP aceptó el mensaje (no garantiza la entrega final en la bandeja)
--   fallido           no se envió (error antes o durante la conversación SMTP con rechazo explícito); se puede reintentar
--   incierto          no se sabe si se envió (p. ej. se cortó la conexión después de enviar, o la reserva venció
--                     después de iniciar SMTP). NUNCA se reintenta automáticamente: el gerente decide un reenvío manual.
--   sin_destinatario  no hay correo válido en preferencias.correo_reportes; no se envió nada
--
-- Lo escribe solo el servidor (llave de servicio) mediante las funciones de abajo. El gerente solo lee (migración 8).

alter table public.reportes_enviados add column if not exists estado              text not null default 'enviado';
alter table public.reportes_enviados add column if not exists intento             integer not null default 1;
alter table public.reportes_enviados add column if not exists solicitud_id        uuid;
alter table public.reportes_enviados add column if not exists solicitado_por      uuid;   -- sin FK: el registro sobrevive a la baja
alter table public.reportes_enviados add column if not exists destinatario        text;   -- enmascarado (ej. ge***@dominio.com)
alter table public.reportes_enviados add column if not exists mensaje_id          text;
alter table public.reportes_enviados add column if not exists error_codigo        text;   -- código corto; nunca la respuesta SMTP completa
alter table public.reportes_enviados add column if not exists creado_en           timestamptz;
alter table public.reportes_enviados add column if not exists actualizado_en      timestamptz;
alter table public.reportes_enviados add column if not exists reservado_hasta     timestamptz;
alter table public.reportes_enviados add column if not exists smtp_iniciado_en    timestamptz;
alter table public.reportes_enviados add column if not exists duplicado_historico boolean not null default false;

-- Filas históricas: su fecha de creación es la de envío
update public.reportes_enviados set creado_en = enviado_en where creado_en is null;
alter table public.reportes_enviados alter column creado_en set default now();
alter table public.reportes_enviados alter column creado_en set not null;
-- enviado_en pasa a significar "aceptado por SMTP": queda vacío mientras no se envíe (las filas históricas conservan su valor)
alter table public.reportes_enviados alter column enviado_en drop not null;

alter table public.reportes_enviados drop constraint if exists reportes_estado_chk;
alter table public.reportes_enviados add constraint reportes_estado_chk
  check (estado in ('procesando','enviado','fallido','incierto','sin_destinatario'));
-- NOT VALID: no se revalidan valores heredados de origen; aplica a toda fila nueva o modificada
alter table public.reportes_enviados drop constraint if exists reportes_origen_chk;
alter table public.reportes_enviados add constraint reportes_origen_chk
  check (origen in ('automatico','manual')) not valid;
alter table public.reportes_enviados drop constraint if exists reportes_mes_chk;
alter table public.reportes_enviados add constraint reportes_mes_chk
  check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$') not valid;
alter table public.reportes_enviados drop constraint if exists reportes_textos_chk;
alter table public.reportes_enviados add constraint reportes_textos_chk check (
  (destinatario is null or char_length(destinatario) <= 254) and
  (mensaje_id is null or char_length(mensaje_id) <= 200) and
  (error_codigo is null or char_length(error_codigo) <= 40));

-- Duplicados históricos de envíos automáticos: se conserva el más antiguo como vigente y los demás se marcan
update public.reportes_enviados r
   set duplicado_historico = true
 where r.origen = 'automatico'
   and r.estado in ('procesando','enviado','incierto')
   and not r.duplicado_historico
   and exists (select 1 from public.reportes_enviados o
                where o.origen = 'automatico' and o.mes = r.mes
                  and o.estado in ('procesando','enviado','incierto') and not o.duplicado_historico
                  and (o.creado_en, o.id) < (r.creado_en, r.id));

-- Barrera final: un solo envío automático "en curso, enviado o incierto" por mes (también ante concurrencia)
create unique index if not exists reportes_auto_mes_idx on public.reportes_enviados (mes)
  where origen = 'automatico' and estado in ('procesando','enviado','incierto') and not duplicado_historico;
-- Idempotencia de cada solicitud manual (doble clic, reintento de red): la misma solicitud no se envía dos veces
create unique index if not exists reportes_solicitud_idx on public.reportes_enviados (solicitud_id) where solicitud_id is not null;
create index if not exists reportes_mes_creado_idx on public.reportes_enviados (mes, creado_en desc);
create index if not exists reportes_origen_creado_idx on public.reportes_enviados (origen, creado_en desc);

-- ── Reserva atómica de un envío ─────────────────────────────────────────────
-- Serializa las reservas con un bloqueo consultivo de la transacción; el índice único parcial es la barrera final.
-- Antes de reservar recupera reservas vencidas: si no se llegó a iniciar SMTP quedan 'fallido' (se pueden reintentar);
-- si SMTP ya se había iniciado quedan 'incierto' (no se reintentan solas).
create or replace function public.reservar_reporte(p_mes text, p_origen text, p_solicitud uuid default null, p_solicitado_por uuid default null)
returns table (id uuid, intento integer)
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare
  v_id uuid;
  v_previos integer;
  v_estado text;
  v_mes_actual text := to_char(now() at time zone 'America/Lima', 'YYYY-MM');
begin
  if p_mes is null or p_mes !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'mes_invalido' using errcode = '22023';
  end if;
  if p_mes > v_mes_actual then
    raise exception 'mes_futuro' using errcode = '22023';
  end if;
  if p_origen is null or p_origen not in ('automatico','manual') then
    raise exception 'origen_invalido' using errcode = '22023';
  end if;
  if p_origen = 'manual' then
    if p_solicitud is null or p_solicitado_por is null then
      raise exception 'solicitud_invalida' using errcode = '22023';
    end if;
    -- Defensa en profundidad: el servidor ya verificó el rol; aquí se revisa otra vez contra auth.users vigente
    if not exists (select 1 from auth.users u
                    where u.id = p_solicitado_por
                      and u.raw_app_meta_data ->> 'rol' = 'gerente'
                      and (u.banned_until is null or u.banned_until <= now())
                      and u.deleted_at is null) then
      raise exception 'solo_gerente' using errcode = '42501';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.reportes_enviados'));

  update public.reportes_enviados r
     set estado = case when r.smtp_iniciado_en is null then 'fallido' else 'incierto' end,
         error_codigo = 'reserva_vencida', actualizado_en = now(), reservado_hasta = null
   where r.estado = 'procesando' and r.reservado_hasta < now();

  if p_solicitud is not null and exists (select 1 from public.reportes_enviados r where r.solicitud_id = p_solicitud) then
    raise exception 'solicitud_repetida' using errcode = '23505';
  end if;

  if p_origen = 'automatico' then
    select r.estado into v_estado from public.reportes_enviados r
     where r.origen = 'automatico' and r.mes = p_mes and not r.duplicado_historico
       and r.estado in ('procesando','enviado','incierto')
     limit 1;
    if found then
      raise exception 'ya_registrado' using errcode = '23505', detail = v_estado;
    end if;
    select count(*)::int into v_previos from public.reportes_enviados r
     where r.origen = 'automatico' and r.mes = p_mes and not r.duplicado_historico;
    if v_previos >= 3 then
      raise exception 'intentos_agotados' using errcode = '54000';
    end if;
  else
    if exists (select 1 from public.reportes_enviados r where r.origen = 'manual' and r.estado = 'procesando') then
      raise exception 'envio_en_curso' using errcode = '55P03';
    end if;
    if (select count(*) from public.reportes_enviados r where r.origen = 'manual' and r.creado_en > now() - interval '10 minutes') >= 3
       or (select count(*) from public.reportes_enviados r where r.origen = 'manual' and r.creado_en > now() - interval '1 day') >= 10 then
      raise exception 'limite_envios' using errcode = '54000';
    end if;
    select count(*)::int into v_previos from public.reportes_enviados r where r.origen = 'manual' and r.mes = p_mes;
  end if;

  insert into public.reportes_enviados
    (mes, origen, estado, intento, solicitud_id, solicitado_por, pagos, total, enviado_en, creado_en, actualizado_en, reservado_hasta)
  values
    (p_mes, p_origen, 'procesando', v_previos + 1, p_solicitud, case when p_origen = 'manual' then p_solicitado_por end,
     0, 0, null, now(), now(), now() + interval '2 minutes')
  returning reportes_enviados.id into v_id;

  return query select v_id, v_previos + 1;
end $$;

-- Marca que se va a iniciar la conversación SMTP. Si la reserva ya no es válida, no se envía nada.
create or replace function public.marcar_inicio_smtp(p_id uuid)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.reportes_enviados
     set smtp_iniciado_en = now(), actualizado_en = now(), reservado_hasta = now() + interval '2 minutes'
   where id = p_id and estado = 'procesando' and reservado_hasta >= now();
  if not found then
    raise exception 'reserva_perdida' using errcode = '55000';
  end if;
end $$;

-- Cierra una reserva con su resultado. Una reserva vencida que se recuperó como 'incierto' puede pasar a 'enviado'
-- si la confirmación del proveedor llega tarde (así el registro refleja lo que el proveedor sí aceptó).
create or replace function public.finalizar_reporte(
  p_id uuid, p_estado text, p_pagos integer default 0, p_total numeric default 0,
  p_destinatario text default null, p_mensaje_id text default null, p_error text default null)
returns void
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_estado is null or p_estado not in ('enviado','fallido','incierto','sin_destinatario') then
    raise exception 'estado_invalido' using errcode = '22023';
  end if;
  update public.reportes_enviados
     set estado = p_estado,
         pagos = greatest(coalesce(p_pagos, 0), 0),
         total = greatest(coalesce(p_total, 0), 0),
         destinatario = left(p_destinatario, 254),
         mensaje_id = left(p_mensaje_id, 200),
         error_codigo = left(p_error, 40),
         enviado_en = case when p_estado = 'enviado' then now() end,
         actualizado_en = now(),
         reservado_hasta = null
   where id = p_id
     and (estado = 'procesando'
          or (estado = 'incierto' and error_codigo = 'reserva_vencida' and p_estado = 'enviado'));
  if not found then
    raise exception 'reserva_perdida' using errcode = '55000';
  end if;
end $$;

revoke all on function public.reservar_reporte(text, text, uuid, uuid) from public, anon, authenticated;
revoke all on function public.marcar_inicio_smtp(uuid) from public, anon, authenticated;
revoke all on function public.finalizar_reporte(uuid, text, integer, numeric, text, text, text) from public, anon, authenticated;
grant execute on function public.reservar_reporte(text, text, uuid, uuid) to service_role;
grant execute on function public.marcar_inicio_smtp(uuid) to service_role;
grant execute on function public.finalizar_reporte(uuid, text, integer, numeric, text, text, text) to service_role;
