-- Avisos en el dispositivo (notificaciones push). Ejecútalo UNA vez en Supabase > SQL Editor.
-- Guarda un registro por dispositivo que activó los avisos. Solo el servidor (llave de servicio) lo lee y escribe:
-- con RLS activado y sin políticas, la llave pública y los usuarios no pueden tocarlo.
create table if not exists public.push_suscripciones (
  endpoint    text primary key,
  datos       jsonb not null,
  usuario_id  uuid,
  rol         text,
  creado_en   timestamptz not null default now()
);
alter table public.push_suscripciones enable row level security;
