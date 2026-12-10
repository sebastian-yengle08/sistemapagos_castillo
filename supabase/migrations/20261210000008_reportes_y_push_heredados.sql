-- 0008 · Estructuras heredadas de reportes (reportes_enviados) y avisos push (push_suscripciones)
-- Las crea SOLO si no existen (en la base real ya existen: ahí no cambia ni una fila) con la misma definición de la
-- rama de avisos, y cierra su acceso. NO borra tablas, columnas ni datos; solo elimina POLÍTICAS abiertas.
--  · reportes_enviados: el esquema heredado la abría a anon ("prototipo reportes") y luego a cualquier authenticated
--    ("acceso reportes_enviados"). Ahora: sin permisos para anon; el gerente solo la lee; escribe únicamente el
--    servidor (llave de servicio, que no pasa por RLS).
--  · push_suscripciones: RLS activa y SIN políticas ni permisos para clientes; solo el servidor la lee y escribe.
-- Las ramas de reportes y notificaciones se adaptan después; esta migración solo preserva y protege la estructura.
-- Es segura de repetir.

create table if not exists public.reportes_enviados (
  id          uuid primary key default gen_random_uuid(),
  mes         text not null,
  origen      text not null,            -- 'automatico' (día 1) o 'manual' (botón del gerente)
  pagos       integer not null default 0,
  total       numeric(14,2) not null default 0,
  enviado_en  timestamptz not null default now()
);

create table if not exists public.push_suscripciones (
  endpoint    text primary key,
  datos       jsonb not null,
  usuario_id  uuid,
  rol         text,
  creado_en   timestamptz not null default now()
);

-- Quitar políticas anteriores (abiertas) de estas dos tablas
do $$
declare p record;
begin
  for p in select schemaname, tablename, policyname from pg_policies
            where schemaname = 'public' and tablename in ('reportes_enviados','push_suscripciones') loop
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
  end loop;
end $$;

alter table public.reportes_enviados  enable row level security;
alter table public.push_suscripciones enable row level security;

revoke all on public.reportes_enviados, public.push_suscripciones from anon, authenticated;
grant all on public.reportes_enviados, public.push_suscripciones to service_role;

-- El gerente puede consultar el registro de envíos; nada más
grant select on public.reportes_enviados to authenticated;
create policy reportes_leer on public.reportes_enviados for select to authenticated
  using ((select public.rol_actual()) = 'gerente');
-- push_suscripciones: sin políticas = solo servidor
