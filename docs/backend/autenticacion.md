# Autenticación (etapa 3.1.C)

El ingreso por PIN se reemplazó por **Supabase Auth con correo y contraseña**. No hay sistema propio de contraseñas, registro público ni elección de rol por parte de la persona.

## Arquitectura

| Pieza | Archivo | Qué hace |
|---|---|---|
| Configuración | `src/auth/config.js` | Valida `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (https, y rechaza claves de servicio). Función pura. |
| Cliente | `src/auth/cliente.js` | Crea el cliente con la clave pública. La sesión vive en `sessionStorage` (al cerrar la pestaña hay que volver a ingresar). |
| Servicio | `src/auth/servicio.js` | `iniciarSesion`, `restaurar`, `rolActual`, `cerrarSesion`, `escuchar`. Recibe el cliente por parámetro (por eso es probable). Traduce errores a mensajes seguros. |
| Validación | `src/auth/validacion.js` | Forma de correo y contraseña en el formulario. |
| Estado | `src/context/AuthContext.jsx` | Estados `cargando · sin_config · sin_sesion · error · activa`; revalida el perfil; cierra por inactividad. |
| Pantalla | `src/pages/LoginPage.jsx` | Antes `PinPage`. Misma composición (panel con orbe 3D, tarjeta), con formulario. |
| Rutas | `src/App.jsx` | Solo con `estado === 'activa'` y perfil válido se muestra algo distinto del ingreso. |

### El perfil sale de la base, no del navegador

El rol es `auth.users.raw_app_meta_data->>'rol'` (`gerente` o `asistente`), que solo se puede escribir desde el panel/SQL. La aplicación lo obtiene llamando a **`public.rol_actual()`** (migración 02), que lee la fila viva de `auth.users` en cada llamada y respeta bloqueos (`banned_until`) y bajas (`deleted_at`). El navegador **no** lee el JWT, los metadatos editables del usuario ni nada guardado en `localStorage`/`sessionStorage` para decidir el rol. La base de datos (RLS y las funciones) sigue siendo la autoridad definitiva: la interfaz solo decide qué mostrar.

### Casos y comportamiento

| Caso | Comportamiento |
|---|---|
| Credenciales incorrectas (correo o clave) | «Correo o contraseña incorrectos.» Mismo mensaje en ambos casos; la contraseña se vacía. |
| Demasiados intentos (límite de Supabase) | Mensaje de espera. No hay contadores propios en el navegador. |
| Sin conexión | Mensaje de red; no se concede nada. |
| Cuenta bloqueada | «No se pudo iniciar sesión con esta cuenta. Contacta al administrador.» |
| Autenticada **sin perfil** o con rol inválido (`admin`, `Gerente`, vacío…) | Se rechaza y se **cierra** la sesión: «Esta cuenta no tiene un perfil autorizado.» |
| Error al consultar el perfil | Se rechaza y se cierra la sesión (nunca se concede por defecto). |
| Restaurar sesión al abrir | Se confirma con el servidor (`getUser`) **y** con `rol_actual()`. Si no se puede comprobar (red/base) → pantalla de error con «Reintentar», sin acceso. |
| Sesión vencida o revocada | Vuelve al ingreso con «Tu sesión venció». |
| Rol cambiado durante la sesión | Se detecta en ≤ 60 s o al volver a la pestaña: la interfaz toma el rol nuevo. |
| Rol retirado o cuenta bloqueada/dada de baja durante la sesión | Se cierra la sesión con aviso. |
| Dos verificaciones seguidas fallan | Se cierra la sesión (no se mantiene acceso sin verificar). |
| Inactividad (15 min) | Cierra la sesión. |
| Falta configuración | Estado de error en la pantalla de ingreso, sin formulario ni modo simulado. |

Se eliminaron: `config/pins.js`, los hashes de PIN, `utils/hash.js`, los contadores de intentos/bloqueos del PIN, la sesión simulada en `sessionStorage` y cualquier ingreso alterno. No existe modo demostración: tampoco se activa como respaldo ante errores de Supabase.

## Qué hace un usuario ya autenticado todavía (alcance de 3.1.C)

Los módulos financieros siguen leyendo/escribiendo el almacén local de demostración (`src/data/store.js`). Para no habilitar a cuentas reales a operar con datos locales, `src/config/integracion.js` define `DATOS_CONECTADOS = false`: se muestra el armazón y la navegación con el perfil correcto y cada sección indica que se conecta en la etapa siguiente. No se cargan ni sincronizan datos locales. Las rutas con control por perfil (`Solo gerente/asistente`) están en `src/RutasModulos.jsx` y se activan al poner el interruptor en `true` (etapa 3.1.D).

## Crear las dos cuentas de prueba (sin guardar credenciales en el repositorio)

1. **Desactivar el registro público**: Authentication → Providers → Email → desactivar «Allow new users to sign up».
2. **Crear las cuentas** en Authentication → Users → *Add user* → *Create new user* (marcar *Auto Confirm User*): una para el gerente y otra para el asistente. Elegir contraseñas fuertes y únicas y **guardarlas en un gestor de contraseñas**, nunca en el repositorio, el chat ni archivos `.env`.
3. **Asignar el rol** en el SQL Editor (reemplazar los marcadores; no se pega ninguna clave):

```sql
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"gerente"}'::jsonb
 where email = '<CORREO-DEL-GERENTE>';

update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"asistente"}'::jsonb
 where email = '<CORREO-DEL-ASISTENTE>';

-- Comprobar (debe mostrar exactamente 'gerente' y 'asistente'):
select email, raw_app_meta_data ->> 'rol' as rol from auth.users order by email;
```

4. **Cambiar el rol** de una cuenta: el mismo `update` con el nuevo valor (rige de inmediato en la base y en ≤ 60 s en la pantalla abierta). **Retirar acceso**: `update auth.users set raw_app_meta_data = raw_app_meta_data - 'rol' where email = '<CORREO>'` o bloquearla desde el panel (*Ban user*).
5. **Cambiar una contraseña**: desde Authentication → Users. Comunicarla por un canal seguro.

## Variables de entorno

Solo públicas, en `.env.local` (ignorado por git) o en la configuración del hosting: `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (clave *anon*/*publishable*). **Nunca** la clave `service_role`: la aplicación la rechaza si detecta ese rol. En esta etapa no se modificó Vercel ni se aplicó ninguna migración remota.

## Recuperación de contraseña

**No está implementada, y no hay botón que la simule.** Hacerlo bien exige configurar en Supabase las URL de redirección permitidas y una pantalla segura de restablecimiento. Por ahora, el restablecimiento lo hace quien administra el proyecto desde el panel. Queda para 3.1.D.

## Pruebas

| Tipo | Archivo | Qué prueban | Qué NO prueban |
|---|---|---|---|
| Unitarias | `src/auth/config.test.js` | Configuración pública, rechazo de claves de servicio, validación del formulario. | — |
| Con doble (mock) | `src/auth/servicio.test.js` | La lógica ante cada respuesta de Supabase: credenciales válidas/inválidas, sin perfil, rol inválido, error de perfil, restaurar, sesión vencida, cambio de rol, cierre. | Supabase Auth real, JWT, expiración real del token, RLS. |
| Estáticas | `src/auth/sinpin.test.js` | No quedan archivos, hashes, contadores ni sesión simulada del PIN; no se lee el rol del JWT; `App.jsx` protege el contenido; autocompletado. | Comportamiento en el navegador. |
| SQL (PGlite) | `npm run test:db` | `rol_actual()`, cambio/bloqueo/baja inmediatos, RLS. | GoTrue, PostgREST. |

Ejecutar: `npm test` (unitarias, mock y estáticas) y `npm run test:db`.

Verificación visual hecha en el navegador (ingreso a 1440×900 y 390×844, claro y oscuro; error de red; sin configuración) usó una URL ficticia y, para ver el armazón posterior al ingreso, un doble del cliente: **no es una verificación contra Supabase real**.

### Pendiente de probar con Supabase real (no se afirma como verificado)

1. Ingreso con las dos cuentas y rechazo de contraseña incorrecta; mensaje de límite de intentos.
2. Cuenta autenticada sin rol → rechazada; con `rol` inválido → rechazada.
3. Cambiar el rol mientras la sesión está abierta; bloquear la cuenta mientras está abierta.
4. Expiración y renovación del token; cierre de sesión en otra pestaña.
5. `rpc('rol_actual')` accesible para `authenticated` y no para `anon`.
6. Registro público desactivado (intentar `signUp` debe fallar).

## Para la etapa 3.1.D

Conectar módulos a tablas/RPC/Storage y activar `DATOS_CONECTADOS`; recuperación de contraseña; administración de usuarios desde la aplicación (hoy es por el panel); mostrar el nombre de la cuenta (`perfiles`) en lugar de solo el rol; enviar el token a endpoints del servidor (reportes) cuando existan.
