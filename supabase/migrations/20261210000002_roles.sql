-- 0002 · Roles
-- ÚNICA FUENTE DE VERDAD DEL ROL: auth.users.raw_app_meta_data ->> 'rol'  ('gerente' | 'asistente').
--  · Solo se asigna desde un canal administrativo: SQL Editor de Supabase o la API de administración con la
--    llave de servicio. Nunca desde la app. El usuario NO puede modificar app_metadata (sí user_metadata,
--    por eso user_metadata se ignora por completo).
--  · rol_actual() lee la fila VIGENTE de auth.users en cada consulta, no el rol que viaja dentro del JWT:
--    un cambio de rol, un bloqueo (banned_until) o una baja rigen de inmediato en la base aunque la sesión
--    del usuario siga abierta. No hace falta esperar a que el token expire.
--  · No hay registro público: hay que desactivar "Allow new users to sign up" en Authentication > Providers > Email.
--    Las cuentas se crean desde el panel (Authentication > Users).
-- Es segura de repetir.

create or replace function public.rol_actual() returns text
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select u.raw_app_meta_data ->> 'rol'
    from auth.users u
   where u.id = auth.uid()
     and u.raw_app_meta_data ->> 'rol' in ('gerente', 'asistente')
     and (u.banned_until is null or u.banned_until <= now())
     and u.deleted_at is null
$$;

revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated, service_role;

-- Nombre visible de cada cuenta (para mostrar quién hizo qué). No otorga ningún permiso.
-- Varias cuentas por rol son posibles: una fila por usuario.
create table if not exists public.perfiles (
  id      uuid primary key references auth.users (id) on delete cascade,
  nombre  text not null check (char_length(btrim(nombre)) between 1 and 60)
);
alter table public.perfiles enable row level security;

-- Asignar o cambiar el rol de una cuenta (como administrador, en el SQL Editor; nunca desde la app):
--   update auth.users
--      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"asistente"}'::jsonb
--    where email = '<correo de la cuenta>';
-- Efecto inmediato en la base. Para cerrar además sus sesiones abiertas: Authentication > Users > (usuario) >
-- "Sign out" o bloquearla con banned_until.
