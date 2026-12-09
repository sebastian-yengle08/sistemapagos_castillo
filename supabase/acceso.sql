-- Acceso con correo y contraseña (Supabase Auth).
-- Ejecútalo UNA vez en Supabase > SQL Editor, DESPUÉS de crear los dos usuarios
-- (Authentication > Users > Add user > "Create new user", con "Auto Confirm User" marcado).
--
-- 1) Perfil de cada cuenta. Cambia los dos correos por los de tus usuarios.
--    El perfil queda en app_metadata, que el usuario NO puede modificar desde la app.
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"asistente"}'::jsonb
 where email = 'ASISTENTE@tu-empresa.com';

update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"gerente"}'::jsonb
 where email = 'GERENTE@tu-empresa.com';

-- 2) Las tablas y los vouchers solo se abren a quien inició sesión (antes los abría la llave pública "anon").
do $$
declare t text;
begin
  foreach t in array array['prestamos','recibos','historial','reportes_enviados'] loop
    execute format('drop policy if exists "prototipo %s" on public.%I', t, t);
    execute format('drop policy if exists "acceso %s" on public.%I', t, t);
    execute format('create policy "acceso %s" on public.%I for all to authenticated using (true) with check (true)', t, t);
  end loop;
end $$;

drop policy if exists "prototipo vouchers ver"    on storage.objects;
drop policy if exists "prototipo vouchers subir"  on storage.objects;
drop policy if exists "prototipo vouchers borrar" on storage.objects;
drop policy if exists "acceso vouchers ver"       on storage.objects;
drop policy if exists "acceso vouchers subir"     on storage.objects;
drop policy if exists "acceso vouchers borrar"    on storage.objects;
create policy "acceso vouchers ver"    on storage.objects for select to authenticated using (bucket_id = 'vouchers');
create policy "acceso vouchers subir"  on storage.objects for insert to authenticated with check (bucket_id = 'vouchers');
create policy "acceso vouchers borrar" on storage.objects for delete to authenticated using (bucket_id = 'vouchers');
