# Reporte mensual por correo (etapa 3.2)

El servidor envía al gerente el reporte de pagos del **mes anterior** en PDF, el primer día de cada mes, y el gerente
puede pedir un envío manual desde **Reportes**. Nada de esto se ha aplicado en la base remota ni desplegado.

## Piezas

| Pieza | Archivo |
|---|---|
| Endpoint (cron + manual) | `api/reporte-mensual.js` |
| Periodo, datos, PDF y flujo de envío | `api/_lib/reporte.js` |
| Acceso a Supabase (llave de servicio) y verificación del gerente | `api/_lib/repositorio.js` |
| Transporte SMTP (Gmail o simulado en local) | `api/_lib/transporte.js` |
| Estados, idempotencia y reserva atómica | `supabase/migrations/20261210000010_reportes_automaticos.sql` |
| Programación | `vercel.json` (`crons`) |
| Interfaz | sección «Envío por correo» de `src/pages/AnaliticaPages.jsx` |

Código histórico reutilizado (commit `cfcbd83`, rama `origin/backup/main-before-redesign`): cálculo del mes anterior en
Lima, enmascarado del destinatario, transporte Gmail con contraseña de aplicación, protección con `CRON_SECRET`,
límite de envíos manuales y registro en `reportes_enviados`. No se reutilizó su PDF (`pdf-lib`, diseño anterior) ni su
lectura de `recibos.pago` (esquema anterior).

## Qué contiene el reporte

El mismo PDF que descarga el gerente (`src/utils/reportePdf.js`, diseño aprobado), generado en el servidor con los
mismos cálculos (`mapearRecibo` + `datosPeriodo`). Solo cambia el texto del pie: «Reporte enviado por correo».

- **Pagos efectuados** del mes por fecha efectiva de pago.
- Solo pagos **vigentes y confirmados**: se excluyen los anulados (incluye los sustituidos por `corregir_pago`), los de
  pasarela cuya transacción no está `aprobada` y los de obligaciones canceladas.
- Importes sumados en **céntimos**.
- Obligaciones con vencimiento en el mes, con su estado y saldo **actuales** (no hay instantánea del cierre).

## Periodo y programación

- Lima usa UTC−5 todo el año (sin horario de verano). El periodo se calcula con `Intl` en `America/Lima`.
- Vercel Cron programa en **UTC**: `0 10 1-3 * *` = 10:00 UTC = **05:00 en Lima**, los días 1, 2 y 3.
- El día 1 envía el reporte del mes anterior. Los días 2 y 3 solo actúan si el envío automático de ese mes terminó en
  `fallido` o `sin_destinatario` (máximo 3 intentos automáticos por mes). Fuera de esos días responde `omitido`.
- **Plan de Vercel:** en Hobby cada cron corre como máximo una vez al día y con precisión de hora (puede ejecutarse
  entre 10:00 y 10:59 UTC). Esta programación respeta ese límite. En Pro la precisión es por minuto. No se verificó qué
  plan tiene el proyecto: hay que confirmarlo en el panel de Vercel. Vercel ha anunciado que Cron Jobs migrará a
  «Schedules»; revisar la configuración si eso ocurre.

## Destinatario

- Fuente única: `preferencias.correo_reportes`, que edita el gerente en Configuración.
- Si está vacío o no es válido: **no se envía**; el intento queda como `sin_destinatario` y la pantalla Reportes indica
  que se configure el correo. El siguiente intento automático (días 2 y 3) o un envío manual lo resuelven.
- `REPORT_TO` **no se usa**. Puede quedar en Vercel como variable heredada sin efecto; usarla como alternativa requeriría
  una decisión explícita y documentada.

## Estados (`reportes_enviados.estado`)

| Estado | Significado | ¿Reintento automático? |
|---|---|---|
| `procesando` | Reservado por el servidor, con plazo de 2 minutos | — (bloquea otro automático) |
| `enviado` | El servidor SMTP **aceptó** el mensaje | No |
| `fallido` | No se aceptó (autenticación, conexión, rechazo 4xx/5xx, error al preparar) | Sí, días 2 y 3 |
| `incierto` | No se sabe si salió (tiempo agotado, conexión cortada, o el proceso se cortó tras iniciar SMTP) | **Nunca**; el gerente decide |
| `sin_destinatario` | No había correo configurado | Sí, días 2 y 3 |

**La aceptación SMTP no garantiza la entrega final** en la bandeja del destinatario (filtros, rebotes posteriores).
La interfaz lo indica al confirmar un envío.

Se guarda: mes, origen, estado, intento, solicitud, quién lo pidió, destinatario enmascarado (`ge***@dominio`),
`Message-ID`, código de error corto (máx. 40 caracteres), cantidad de pagos y total. **No** se guarda la respuesta SMTP.

## Idempotencia y concurrencia

- `reservar_reporte` serializa las reservas con un bloqueo consultivo de transacción y crea la fila `procesando`.
- Índice único parcial `reportes_auto_mes_idx`: un solo envío automático `procesando`, `enviado` o `incierto` por mes,
  aunque lleguen solicitudes simultáneas o se salte la función.
- Los envíos **manuales** son intencionales y no chocan con el automático: cada uno lleva un `solicitud_id` (UUID
  generado al confirmar) con índice único, de modo que un doble clic o un reintento de red no envía dos veces.
- Límites manuales: uno a la vez, 3 cada 10 minutos y 10 por día.
- **No hay garantía de «exactamente una vez»**: si el proveedor acepta el correo y se pierde la respuesta, o el proceso se
  corta después de iniciar SMTP, el estado queda `incierto` y nunca se reintenta solo. Eso evita duplicados automáticos,
  pero en ese caso puede no haber salido ningún correo: el gerente revisa la bandeja y decide un reenvío manual.

### Recuperación de reservas interrumpidas

Cada reserva vence a los 2 minutos (la función tiene un máximo de 30 s). Antes de reservar, se recuperan las vencidas:

- sin SMTP iniciado (`smtp_iniciado_en` vacío) → `fallido` (no salió nada; se puede reintentar);
- con SMTP iniciado → `incierto` (no se reintenta solo).

Si el proveedor aceptó y la actualización en Supabase falla, se reintenta 3 veces; si sigue fallando, la API responde
`incierto` (`registro_pendiente`) y la reserva vencida queda `incierto`. Si la confirmación llega tarde,
`finalizar_reporte` permite pasar ese `incierto` a `enviado`.

## Seguridad

- **Cron:** `GET` con `Authorization: Bearer <CRON_SECRET>` (Vercel lo envía solo), comparado en tiempo constante. Sin
  `CRON_SECRET` configurado se rechaza toda llamada.
- **Manual:** `POST` con el token de sesión de Supabase. El servidor valida la sesión (`auth.getUser`) y el rol vigente en
  la base (`rol_actual()`); no usa roles enviados por el cliente ni el rol del JWT. `reservar_reporte` vuelve a comprobar
  que el solicitante sea un gerente vigente.
- `reservar_reporte`, `marcar_inicio_smtp` y `finalizar_reporte` son `security definer` con `search_path` fijo y solo
  `service_role` puede ejecutarlas. El gerente solo **lee** `reportes_enviados`.
- La llave de servicio y las credenciales de Gmail solo existen en el servidor. Los registros de la función solo
  contienen códigos cortos (sin secretos, correos ni importes).

## Variables del servidor (Vercel)

`GMAIL_USER`, `GMAIL_APP_PASSWORD`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `VITE_SUPABASE_URL` (o `SUPABASE_URL`) y
`VITE_SUPABASE_ANON_KEY`. Ninguna se modificó en esta etapa.

## Prueba local (sin correos reales)

```powershell
npx.cmd --yes supabase@3.5.0 start
$estadoLocal = npx.cmd --yes supabase@3.5.0 status -o json | ConvertFrom-Json
$env:LOCAL_SUPABASE_URL = $estadoLocal.API_URL
$env:LOCAL_SUPABASE_ANON_KEY = $estadoLocal.ANON_KEY
$env:LOCAL_SUPABASE_SERVICE_KEY = $estadoLocal.SERVICE_ROLE_KEY
node supabase/tests/reportes.local.mjs
Remove-Item Env:LOCAL_SUPABASE_SERVICE_KEY
```

Para probar la interfaz con `npm run dev`, la ruta `/api/reporte-mensual` la atiende un middleware solo de desarrollo.
La URL y la clave pública de Supabase se toman de `.env.local`; en la misma terminal se definen, con las claves
**locales**, `SUPABASE_SERVICE_ROLE_KEY`, `REPORTE_SMTP=simulado` y, opcionalmente, `REPORTE_SMTP_DIR` (carpeta donde
se guarda el PDF «enviado»). El modo simulado no contacta ningún servidor de correo y se rechaza si `VERCEL` está definido.

## Activación en producción (pendiente)

1. Revisar la tabla `reportes_enviados` real (columnas y duplicados) y aplicar la migración 10 con el procedimiento de
   `supabase/README.md`.
2. Confirmar el plan de Vercel y que existan las variables listadas arriba (el `GMAIL_APP_PASSWORD` debe ser una
   contraseña de aplicación vigente de `GMAIL_USER`).
3. Desplegar la rama aprobada; comprobar en Vercel → Settings → Cron Jobs que aparece `/api/reporte-mensual`.
4. Configurar el correo para reportes en Configuración (gerente) y hacer un envío manual de prueba a una dirección propia.
5. Revisar `reportes_enviados` tras el primer día 1 y los registros de la función.
