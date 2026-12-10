# Avisos en el dispositivo: Web Push (etapa 3.3)

Cuando una obligación **vence hoy** (fecha civil de America/Lima), los dispositivos activados reciben una notificación
aunque la aplicación esté cerrada, sin ingresar al sistema ni recibir un correo. Se usa Web Push estándar: service
worker, claves VAPID y un envío programado desde el servidor. Nada de esto se ha aplicado en la base remota ni
desplegado.

## Piezas

| Pieza | Archivo |
|---|---|
| Endpoint (cron + dispositivo) | `api/avisos-push.js` |
| Validación, armado de avisos y flujo de envío | `api/_lib/push.js` |
| Envío real con VAPID (`web-push`) | `api/_lib/emisorPush.js` |
| Acceso a Supabase y verificación de sesión | `api/_lib/repositorio.js` (`crearRepositorioPush`, `verificarSesion`) |
| Utilidades HTTP | `api/_lib/http.js` |
| Tablas, idempotencia y funciones | `supabase/migrations/20261210000011_avisos_push.sql` |
| Service worker | `public/sw.js` |
| Navegador: compatibilidad, permiso, suscripción | `src/utils/push.js`, `src/utils/pushEstado.js` |
| Interfaz | `src/components/AvisosDispositivo.jsx` en Configuración › Notificaciones |
| Programación | `vercel.json` (**cron pendiente de autorización**, ver abajo) |

Código reutilizado de `origin/feat/avisos-push` (`b0b69fb`), adaptado: registro del service worker y conversión de la
clave VAPID, aviso de prueba al activar (ahora además confirma la suscripción), limpieza de claves pegadas con comillas o
espacios, retiro de suscripciones 404/410 y manejo de `push` / `notificationclick` en `sw.js`. No se reutilizó: el envío
a todas las suscripciones sin usuario ni preferencias, la falta de deduplicación, el texto con empresas e importes, la
consulta `estado != 'Pagado'` (incluía canceladas), el `push.sql` sin revocar permisos, el botón en la cabecera ni el
cron diario a las 07:00.

## Cuándo y a quién se avisa

- **Fuente:** `recibos` con `estado = 'Pendiente'`, `cancelado_en` vacío (incluye cuotas de préstamos cancelados), sin
  pago vigente en `pagos` (`anulado_en is null`) y `fecha_limite` igual a la fecha de hoy en Lima.
- **Preferencia:** `preferencias.notificaciones` (la misma fila de siempre; no hay preferencias por rol ni por usuario).
  Desactivada → no se envía nada. Solo el gerente la cambia.
- **Destinatarios:** cada dispositivo **confirmado** de cualquier cuenta con rol vigente (`gerente` o `asistente`, sin
  bloqueo ni baja; se revisa en `auth.users` en cada envío).
- **Contenido:** sin importes, empresas ni datos del pago (se ve en la pantalla de bloqueo). Hasta 3 obligaciones del
  día: una notificación por obligación («Vence hoy · Una obligación vence hoy») que abre `/recibos/<id>`. Con más de 3:
  un solo resumen («N obligaciones vencen hoy») que abre `/deudas`.
- **Al pulsar:** el service worker abre la ruta (o lleva a ella una ventana abierta de la app). Sin sesión, la app
  muestra el ingreso y, al ingresar, sigue en la misma ruta (la sesión vive en `sessionStorage`, así que tras cerrar la
  pestaña siempre se pide ingresar).
- **Vigencia:** el TTL vence al terminar el día en Lima: un «vence hoy» no se entrega mañana.

## Hora del aviso y plan de Vercel

- **Hora fija para todos: 09:00 en Lima** (`HORA_AVISO` en `api/_lib/push.js`, `HORA_AVISO_PUSH` en
  `src/config/constantes.js`). `preferencias.hora_aviso` **no se usa**: con un cron diario no hay horas por usuario. La
  columna se conserva y la pantalla ya no la edita.
- Cron propuesto: `0 14 * * *` = 14:00 UTC = 09:00 en Lima (UTC−5 todo el año).
- **Plan Hobby (asumido, no verificado):** un cron corre como máximo una vez al día y con precisión de una hora, así que
  el aviso puede salir **entre las 09:00 y las 09:59**. En Pro la precisión es por minuto. Vercel limita también la
  cantidad de crons por proyecto según el plan: confirmar en el panel que admite este segundo cron.
- El endpoint no envía antes de las 09:00 ni desde las 22:00 de Lima aunque alguien lo llame (`antes_de_hora`,
  `fuera_de_horario`).
- **El cron NO está agregado a `vercel.json`**: requiere autorización. La entrada a agregar es:

  ```json
  "crons": [
    { "path": "/api/reporte-mensual", "schedule": "0 10 1-3 * *" },
    { "path": "/api/avisos-push", "schedule": "0 14 * * *" }
  ],
  "functions": { "api/reporte-mensual.js": { "maxDuration": 30 }, "api/avisos-push.js": { "maxDuration": 30 } }
  ```

  Sin ella no existe ninguna ejecución programada: los avisos solo saldrían llamando al endpoint a mano con el secreto.

## Endpoint `/api/avisos-push`

| Llamada | Autorización | Resultado |
|---|---|---|
| `GET` | `Authorization: Bearer <CRON_SECRET>` (comparación en tiempo constante) | Envía los avisos del día y responde un resumen con cantidades: `avisos`, `enviados`, `repetidos`, `fallidos`, `expiradas`, `inciertos`. 401 sin secreto válido; 503 si falta configuración. |
| `POST {accion:'estado', endpoint}` | Sesión de Supabase, rol vigente gerente o asistente (validado en el servidor con `rol_actual`) | `confirmada` · `pendiente` · `ajena` · `inexistente` |
| `POST {accion:'suscribir', suscripcion}` | Igual | Registra la suscripción **del usuario de la sesión**, envía un aviso de prueba y solo si el servicio push lo acepta la marca como confirmada. Si no, la retira (502). |
| `POST {accion:'quitar', endpoint}` | Igual | Elimina la suscripción solo si es del usuario. |

Errores con mensaje claro: `suscripcion_ajena` (409), `limite_dispositivos` (409, máximo 10 por cuenta),
`servicio_no_admitido` / `suscripcion_invalida` (400), `prueba_fallida` / `vapid_rechazada` (502).

## Seguridad

- `push_suscripciones` y `push_envios`: RLS activa, **sin políticas** y sin permisos para `anon`/`authenticated`. Todo
  pasa por funciones `SECURITY DEFINER` con `search_path` fijo que solo `service_role` puede ejecutar; las funciones
  vuelven a comprobar el rol vigente en `auth.users`.
- El usuario sale siempre de la sesión validada en el servidor, nunca del cuerpo de la solicitud.
- Una suscripción de otra cuenta no se reasigna ni se quita (`suscripcion_ajena`, `quitada:false`).
- **Sin solicitudes arbitrarias desde el servidor:** solo se aceptan endpoints `https` sin credenciales ni puerto en los
  servicios push conocidos: `fcm.googleapis.com` (Chrome, Edge en Android), `*.notify.windows.com` (Edge en Windows),
  `updates.push.services.mozilla.com` (Firefox) y `web.push.apple.com` (Safari/iOS). Claves con su longitud exacta
  (P-256 de 65 bytes, secreto de 16). Cuerpo máximo 4 KB.
- La clave privada VAPID y la llave de servicio solo existen en el servidor. Si `VAPID_PUBLIC_KEY` y
  `VITE_VAPID_PUBLIC_KEY` existen y difieren, no se envía nada (`configuracion_incompleta`).
- Los registros de la función solo contienen códigos cortos: nunca endpoints, claves, tokens ni datos de obligaciones.
- Filas heredadas de `push_suscripciones` (rama de avisos): se conservan **sin confirmar** y no reciben nada hasta que su
  dispositivo vuelva a activar los avisos con una cuenta.

### Dispositivo compartido, cierre de sesión y cambio de cuenta

- La suscripción es del **dispositivo**, asociada a la cuenta que la activó. Cerrar sesión (o que venza por
  inactividad, o cerrar la pestaña) **no** la quita: si la quitara, los avisos dejarían de llegar en cuanto se cierra la
  app, que es justamente cuando se necesitan.
- Lo que se ve sin sesión es solo «Una obligación vence hoy» / «N obligaciones vencen hoy». Abrir el detalle exige
  ingresar. Gerente y asistente reciben lo mismo, así que no se filtra nada entre cuentas.
- Si otra cuenta ingresa en ese navegador, Configuración muestra «Este dispositivo recibe los avisos de otra cuenta» con
  **Usar con mi cuenta**: el navegador anula la suscripción anterior y crea una nueva para la cuenta actual. La fila de
  la otra cuenta no se toca en el servidor; se retira sola en el primer envío (410).
- **Desactivar** quita la suscripción del servidor (si es de esa cuenta) y la anula en el navegador.

## Idempotencia, reintentos y concurrencia

- `push_envios` tiene un índice único por **dispositivo, fecha de Lima, evento y obligación** (barrera final, también si
  se salta la función). `reservar_aviso_push` serializa con un bloqueo consultivo; dos cron simultáneos no duplican
  (probado con 5 ejecuciones simultáneas contra Supabase local).
- Estados: `procesando` (plazo 2 min), `enviado` (el servicio push lo aceptó), `fallido` (reintentable, máximo 3 intentos
  por aviso), `expirada` (404/410: la suscripción se elimina), `incierto` (conexión cortada o reserva vencida: **nunca**
  se reintenta solo, para no duplicar).
- Errores transitorios (429, 5xx, sin DNS/conexión) se reintentan una vez en la misma ejecución. Una ejecución posterior
  del mismo día solo reintenta los `fallido`.
- 401/403 del servicio push (`vapid_rechazada`): las claves no corresponden con las de la suscripción.
- **«Enviado» significa que el servicio push lo aceptó**, no que el usuario lo vio: el navegador puede estar cerrado,
  sin conexión o con las notificaciones silenciadas por el sistema.

## Compatibilidad

| Entorno | Estado |
|---|---|
| Chrome 158 de escritorio (Windows) | **Verificado** con un perfil temporal: activación desde la interfaz, aviso de prueba recibido, aviso del día recibido **con la pestaña de la app cerrada**, apertura de la ruta, desactivación. |
| Edge de escritorio (Windows) | **No verificado** (usa WNS, `*.notify.windows.com`, admitido por el servidor). |
| Navegador integrado de la app Claude | No admite service workers: no sirve para probar. |
| Firefox, Safari de macOS | No verificados. |
| Android (Chrome) | **No verificado.** |
| iPhone / iPad | **No verificado.** Solo iOS/iPadOS 16.4 o posterior, con la app **instalada en la pantalla de inicio** y abierta desde allí (`manifest.webmanifest` ya existe). En Safari sin instalar, la pantalla lo indica. |

**Pestaña cerrada ≠ navegador cerrado.** Verificado: con la pestaña de la app cerrada y el navegador abierto el aviso
llega. Si el navegador está **cerrado por completo** (en Windows, Chrome puede seguir en segundo plano según su opción
«Seguir ejecutando aplicaciones en segundo plano»), o el sistema restringe su ejecución en segundo plano (ahorro de
batería en Android, iOS), el servicio push guarda el mensaje y lo entrega al volver a abrir el navegador, **solo durante
ese mismo día** (TTL). Eso no se verificó.

## Variables

| Variable | Dónde | Uso |
|---|---|---|
| `VITE_VAPID_PUBLIC_KEY` | Build (navegador) | Clave pública con la que se suscribe el navegador |
| `VAPID_PUBLIC_KEY` | Servidor | Igual a la anterior (si falta, se usa `VITE_VAPID_PUBLIC_KEY`) |
| `VAPID_PRIVATE_KEY` | **Solo servidor** | Firma VAPID |
| `VAPID_SUBJECT` | Servidor | `mailto:correo` o URL https de contacto |
| `CRON_SECRET` | Servidor | La misma del reporte mensual |
| `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Servidor | Igual que el reporte |

No se verificó en Vercel si existen. **No regenerar las claves VAPID de producción**: invalidaría todas las
suscripciones. Para pruebas locales, generar claves propias (`npx web-push generate-vapid-keys`) y no reutilizarlas.

## Pruebas

```powershell
npm test                                   # incluye api/**/*.test.js y src/**/*.test.js
node --test "api/**/*.test.js"             # solo el servidor (con Node 24 hace falta el patrón)
npm run test:db                            # PGlite: migración 11 (sección 12)
```

Contra Supabase local (envío **simulado**, no contacta servicios push):

```powershell
npx.cmd --yes supabase@3.5.0 migration up --local
$estadoLocal = npx.cmd --yes supabase@3.5.0 status -o json | ConvertFrom-Json
$env:LOCAL_SUPABASE_URL = $estadoLocal.API_URL
$env:LOCAL_SUPABASE_ANON_KEY = $estadoLocal.ANON_KEY
$env:LOCAL_SUPABASE_SERVICE_KEY = $estadoLocal.SERVICE_ROLE_KEY
node supabase/tests/push.local.mjs
Remove-Item Env:LOCAL_SUPABASE_SERVICE_KEY
```

### Prueba manual con un navegador real (local)

1. Generar claves VAPID **de prueba** y, en la terminal, definir `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY`,
   `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` y la `SUPABASE_SERVICE_ROLE_KEY` **local**; luego `npm run dev`.
2. En Chrome o Edge de escritorio, ingresar, abrir Configuración › Notificaciones › **Activar**. Debe llegar «Avisos
   activados» y la fila debe decir «Este dispositivo recibe los avisos».
3. Crear una obligación que venza hoy, activar «Avisos de vencimiento» (gerente) y **cerrar la pestaña**.
4. Llamar `GET /api/avisos-push` con `Authorization: Bearer <CRON_SECRET>` **después de las 09:00 de Lima**.
5. Pulsar la notificación: abre la obligación (pide ingresar si no hay sesión).

## Activación en producción (pendiente)

1. Inspeccionar `push_suscripciones` en la base real y aplicar la migración 11 con el procedimiento de
   `supabase/README.md` (primero en un proyecto de pruebas).
2. Confirmar el plan de Vercel y que existan las variables de arriba, con `VAPID_PUBLIC_KEY` igual a
   `VITE_VAPID_PUBLIC_KEY`.
3. Autorizar y agregar el cron a `vercel.json`; desplegar.
4. Activar los avisos en un dispositivo propio y comprobar el aviso de prueba antes de anunciarlo.
