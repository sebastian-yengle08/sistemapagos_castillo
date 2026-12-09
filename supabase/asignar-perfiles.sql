-- Asigna el perfil a las dos cuentas ya creadas. Pégalo en Supabase > SQL Editor y ejecútalo.
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"asistente"}'::jsonb
 where email = 'yengleasistente@gmail.com';

update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"gerente"}'::jsonb
 where email = 'riosgerente@gmail.com';

-- Comprobación: debe listar los dos correos con su rol.
select email, raw_app_meta_data->>'rol' as rol from auth.users;
