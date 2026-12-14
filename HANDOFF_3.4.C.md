# Handoff de 3.4.C: frontend de pagos directos

La rama `feat/direct-payment-frontend` parte de `origin/feat/direct-payment-backend` (`9787c83d1160ba6d5a94f52d644b6ba78ed1cb96`, PR #10 sin fusionar). Esta etapa integra el contrato de `HANDOFF_3.4.B.md` y no modifica el backend, las migraciones ni `vercel.json`.

## Qué se implementó

| Rol | Ubicación | Funcionalidad |
| --- | --- | --- |
| Gerente | Configuración → Medios de pago → **Gestionar autorizaciones** (`/metodos/autorizaciones`) | Obligaciones elegibles con proveedor, concepto, importe y vencimiento. Autorización del importe completo con el Card Payment Brick oficial. Reservas vigentes con fecha de expiración y últimos 4 dígitos. Cancelación con confirmación. Operaciones en curso, inciertas o vencidas con conciliación. Resultados de la sesión |
| Asistente | Obligaciones → detalle de la obligación | Estado de la reserva y acción **Pagar** con confirmación de importe y proveedor. Captura sin datos de tarjeta. Conciliación y consulta del estado |
| Ambos | Listado de obligaciones | Estados visibles: **Fondos reservados**, **Pago por verificar**, **Reserva vencida** y **Pago en procesamiento**, también como filtros |

La interfaz presenta la autorización como una **reserva de fondos**. La obligación sigue pendiente hasta que el backend devuelve `fase: "confirmada"`. La tarjeta no se guarda ni se reutiliza.

## Arquitectura

| Archivo | Responsabilidad |
| --- | --- |
| `src/pagoDirecto/servicio.js` | Capa única de acceso a `/api/pago-directo`. Usa el token Bearer de Supabase Auth, `cache: no-store` y los cuerpos exactos del contrato. Bloquea solicitudes duplicadas simultáneas y clasifica las respuestas como éxito, error o resultado incierto |
| `src/pagoDirecto/operar.js` | `ejecutarOperacion`: ante red caída, 5xx o `resultado_incierto`, consulta el estado persistido (`?id=` o `?reciboId=`) **sin repetir la mutación**. También valida la configuración pública y filtra las obligaciones elegibles |
| `src/pagoDirecto/fases.js` | Traduce cada fase a texto, tono y acciones permitidas por rol. Calcula `vencida` igual que la API. `construirTarjeta` copia solo los campos permitidos del Brick |
| `src/pagoDirecto/cliente.js` | Instancia del navegador. Obtiene el token de la sesión y lee la configuración pública de Vite |
| `src/pagoDirecto/BrickTarjeta.jsx` | Card Payment Brick con carga diferida (chunk de 4,7 kB). Usa importe exacto, cuota única, callbacks estables y tema claro u oscuro. Al desmontarse, el SDK ejecuta `unmount()` |
| `src/pagoDirecto/componentes.jsx` | `EstadoOperacion` y `PagoDirectoDetalle`, la sección del detalle de la obligación |
| `src/pages/AutorizacionesPage.jsx` | Vista del gerente |

Cambios en módulos existentes: ruta protegida con `SoloGerente` (`RutasModulos.jsx`), botón en `MediosPage.jsx`, sección en `ReciboDetallePage.jsx`, estados en `estadoDeuda` (`Sprint2Common.jsx`), tonos y la prop opcional `tono` en `Insignia` (`ui.jsx`), filtros en `DeudasPage.jsx`, estilos `direct-*` en `operaciones.css` y variables públicas documentadas en `.env.example`.

### Dependencia nueva

`@mercadopago/sdk-react@1.2.0` (con `@mercadopago/sdk-js@0.0.3`) es el SDK oficial para React requerido por la etapa. Permite que el PAN, el CVV y el vencimiento se introduzcan únicamente dentro de los campos seguros del Brick. `npm audit` informa dos avisos altos de `react-router` que ya existían. No proceden del SDK.

### Seguridad del token y de los datos de tarjeta

- El token efímero existe solo dentro de `onSubmit` → `construirTarjeta` → la solicitud POST. No se guarda en estado de React, Supabase, `localStorage`, `sessionStorage`, cookies ni logs. Los errores del SDK no se registran.
- `construirTarjeta` descarta cualquier campo ajeno al contrato, incluidos el importe y los datos de tarjeta, y rechaza más de una cuota.
- `leerConfigDirecto` solo acepta una Public Key `TEST-`. El frontend no recibe Access Token ni `service_role`.
- Tras un intento de reserva, el formulario se cierra siempre para no reenviar un token ya usado.

### Fases y bloqueos

| Fase | Interfaz |
| --- | --- |
| Sin autorización | El gerente ve la obligación en elegibles y puede **Autorizar** |
| `autorizando`, `capturando`, `cancelando` | Indicador de proceso y acciones de pago deshabilitadas. Se ofrece conciliar |
| `autorizada` | Asistente: **Pagar**. Gerente: **Cancelar reserva** |
| `confirmada` | Mensaje de confirmación. Se recargan los datos y la obligación pasa a pagada con el pago `origen = 'pasarela'` |
| `cancelada`, `vencida_confirmada` | La obligación vuelve a ser elegible |
| `rechazada` | Se informa el rechazo. La obligación vuelve a ser elegible según el backend |
| `vencida` | Sin captura. El bloqueo se mantiene y se ofrece conciliar |
| `incierta` | El bloqueo se mantiene y se ofrece conciliar |

Mientras exista una transacción abierta, el detalle oculta **Registrar pago manual**, **Editar** y **Eliminar**. La base mantiene además su propia barrera. Después de cada acción se vuelven a leer Supabase y la API. No hay actualizaciones optimistas. Un HTTP 200 se interpreta siempre según `fase`.

## Verificación local

| Comprobación | Resultado |
| --- | --- |
| `npm test` | **151/151** (127 de 3.4.B + 24 nuevas) |
| `npm run test:db` | **62/62** |
| `npm run build` | Aprobado. Se mantiene el aviso previo de un chunk mayor que 500 kB. El Brick va en un chunk aparte |
| `git diff --check` | Sin errores |
| `vercel.json` | Sin cambios. Conserva los crons de reportes y avisos |

`src/pagoDirecto/integracion.test.js` conecta la capa de servicio del frontend con el manejador real `crearManejador` y el servicio real `crearServicioDirecto`. Mercado Pago se simula y el repositorio en memoria reproduce las reglas de las RPC `directo_*`.

| # | Escenario obligatorio | Evidencia |
| --- | --- | --- |
| 1–4 | Autorización, visualización por el asistente, captura sin tarjeta y obligación pagada | Prueba `1-4` y capturas de ambas sesiones |
| 5 | Cancelación por el gerente | Prueba `5` y captura de la confirmación |
| 6 | Rechazo | Prueba `6` |
| 7 | Reserva vencida | Prueba `7` y captura con Supabase local |
| 8 | Resultado incierto y conciliación | Prueba `8` y captura del detalle `incierta` |
| 9 | Pérdida de respuesta y recuperación | Pruebas `9` y `9b`, más pruebas unitarias de `ejecutarOperacion` |
| 10 | Doble clic y solicitudes duplicadas | Prueba `10` y prueba unitaria `un doble clic genera una sola solicitud` |
| 11 | Bloqueo del pago manual | Captura del detalle sin **Registrar pago manual**. Prueba de base de datos de 3.4.B |
| 12 | Restricciones por rol | Prueba `12`. Un asistente que abre `/metodos/autorizaciones` vuelve a `/` y no ve el botón |
| 13 | Persistencia tras recargar | Prueba `13`. El estado se lee de Supabase y se comprobó con navegación directa |
| 14 | Compatibilidad con pagos manuales | Suites existentes aprobadas. El flujo manual no cambia sin transacción abierta |
| 15 | Diseño adaptable, modo claro y oscuro | Capturas en `docs/redesign/evidencias/etapa-3-4-c/` a 1440 px y 375 px |

La revisión visual usó Supabase local (`127.0.0.1:55321`) con la migración 013 aplicada y dos pestañas con sesiones independientes. El backend usó un Access Token ficticio, por lo que solo se ejecutaron lecturas. **No se envió ningún POST a Mercado Pago.** Las fases `autorizada`, `incierta` y `vencida` se crearon como filas sintéticas para revisar la interfaz y se eliminaron después. Con una Public Key ficticia, el SDK no crea el Brick y la vista muestra el error de carga tras 15 s. El renderizado real del formulario queda pendiente de la Public Key de Ríos.

## Datos locales preparados

En el Supabase **local** quedan el proveedor `Ríos` (`7a1c0c3e-5b2d-4c8e-9f10-3d4e5f6a7b8c`, activo) y dos obligaciones sintéticas ordinarias en PEN de S/ 5.00, sin préstamo:

- `DEMO-RIOS-CAPTURA` para la autorización y la captura.
- `DEMO-RIOS-CANCELA` para la segunda autorización y su cancelación.

## Demostración Sandbox (requiere autorización explícita)

1. Inicia Docker Desktop y confirma que `npx.cmd --yes supabase@3.5.0 status` apunta a `127.0.0.1`.
2. En `.env.local`, ignorado por git, conserva la URL y la anon key locales y añade:
   - `VITE_MP_RIOS_SANDBOX_PUBLIC_KEY=TEST-…` con la Public Key de prueba de la aplicación de Ríos.
   - `VITE_MP_RIOS_PROVEEDOR_ID=7a1c0c3e-5b2d-4c8e-9f10-3d4e5f6a7b8c`.
3. En la misma terminal donde se ejecutará Vite, define las variables del servidor sin guardarlas en el repositorio:

```powershell
$env:SUPABASE_URL = 'http://127.0.0.1:55321'
```

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY = '<SERVICE_ROLE_KEY de "supabase status -o env">'
```

```powershell
$env:MP_RIOS_PROVEEDOR_ID = '7a1c0c3e-5b2d-4c8e-9f10-3d4e5f6a7b8c'
```

```powershell
$env:MP_RIOS_SANDBOX_COLLECTOR_ID = '<collector de prueba confirmado con Ríos>'
```

```powershell
$env:MP_RIOS_SANDBOX_ACCESS_TOKEN = '<Access Token TEST- de la misma aplicación>'
```

```powershell
npm run dev
```

4. **Perfil A (gerente):** abre Configuración → Medios de pago → Gestionar autorizaciones. Autoriza `DEMO-RIOS-CAPTURA` con una [tarjeta de prueba](https://www.mercadopago.com.pe/developers/es/docs/checkout-bricks/additional-content/your-integrations/test/cards) y comprueba que aparece como **Fondos reservados**.
5. **Perfil B (asistente):** abre Obligaciones → `DEMO-RIOS-CAPTURA` → **Pagar** → confirma. Espera **Pago confirmado**. La obligación debe pasar a pagada y aparecer en Pagos registrados con medio Mercado Pago.
6. Comprueba en la base local que `recibos.estado = 'Pagado'` y que existe un registro en `pagos` con `origen = 'pasarela'` y `transaccion_id` asignado.
7. **Perfil A:** autoriza `DEMO-RIOS-CANCELA`, pulsa **Cancelar reserva** y confirma. Espera **Reserva cancelada**. La obligación vuelve a elegibles.
8. Si cualquier paso muestra **Pago por verificar**, no repitas la operación. Usa **Conciliar** y conserva el ID de transacción para soporte.

## Resultados Sandbox (11/12/2026)

Ejecutado con Supabase local y credenciales `TEST-` de Ríos, con autorización explícita del equipo. Importe S/ 5.00, una cuota, tarjeta de prueba publicada por Mercado Pago (titular `APRO`).

| Obligación | Operación | Payment ID | Resultado en MP | Resultado local |
|---|---|---|---|---|
| `DEMO-RIOS-CAPTURA` | Reservar (comprador `@testuser.com`) | — | Sin pago creado (búsqueda: 0 resultados) | `incierta`, bloqueada; conciliación `busqueda_sin_resultado`. Se conserva como evidencia del bloqueo |
| `DEMO-RIOS-CAPTURA-2` | Reservar | `1357020759` | `authorized / pending_capture` | Fondos reservados, vence en 5 días |
| `DEMO-RIOS-CAPTURA-2` | Capturar (asistente) | `1357020759` | `approved / accredited` | Recibo `Pagado`; pago `origen = pasarela`, medio Mercado Pago, sin comprobante, con `transaccion_id` |
| `DEMO-RIOS-CANCELA` | Reservar | `1329072928` | `authorized / pending_capture` | Fondos reservados |
| `DEMO-RIOS-CANCELA` | Cancelar (gerente) | `1329072928` | `cancelled / by_collector` | Recibo `Pendiente`, sin pagos, vuelve a elegibles |

Hallazgos:

- Con un comprador `@testuser.com` Mercado Pago rechaza la creación y el backend responde `resultado_incierto` sin Payment ID. Con un correo genérico (`poc.reserva@example.com`, como en 3.4.A.5) funciona. Debe documentarse para el equipo y la demo.
- El backend no persiste el código de error ni el detalle de Mercado Pago cuando la creación falla, lo que dificulta diagnosticar. Se comunica a Diego como mejora; no se modificó su rama.
- Una reserva `incierta` sin pago en Mercado Pago queda bloqueada indefinidamente (`DEMO-RIOS-CAPTURA`). Requiere un procedimiento de liberación manual definido por backend.

Evidencias: `docs/redesign/evidencias/etapa-3-4-c/sandbox-*.jpg`.

## Limitaciones

- Los resultados definitivos se muestran durante la sesión. Después de recargar, la API solo lista reservas vigentes y el historial completo se obtiene por recibo, que es la vía de recuperación.
- Si una reserva pierde la respuesta antes de crearse la transacción, la recuperación por recibo puede mostrar la transacción anterior más reciente. El backend sigue impidiendo duplicados mediante `pago_en_proceso`.
- `VITE_MP_RIOS_PROVEEDOR_ID` duplica en el frontend el UUID del servidor solo para filtrar elegibles. Si no coincide, el backend rechaza con `proveedor_no_habilitado`.
- Sin webhook ni cron de pagos directos. La conciliación es explícita, como en 3.4.B.
- El Brick se validó con la Public Key Sandbox de Ríos: renderiza, tokeniza y reserva. Los campos seguros de tarjeta no aceptan entrada automatizada, por lo que la demo requiere escribirlos a mano.

## Veredicto

**GO en Sandbox:** reserva, captura y cancelación verificadas de extremo a extremo, y el bloqueo ante resultado incierto se comportó como se diseñó. **NO-GO para cobros reales y producción** hasta resolver la liberación de reservas `incierta` sin pago y la persistencia del error de Mercado Pago en backend.
