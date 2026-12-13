# Handoff 3.4.C.1 — pagos directos solo a proveedores

## Validación integrada definitiva — 3.4.C.1.B

Resultado **GO para actualizar los PR #10 y #11**, sujeto a la revisión normal de los PR. Backend `2aba0be070fd632406dc44dbd006a36d649a77f9`; frontend integra ese commit. No se modificó código funcional ni se repitieron las suites completas.

`e2e/pago-directo-local.mjs` ejecuta el servicio del frontend, el manejador y las RPC reales con sesiones reales de gerente y asistente de Supabase local. Mercado Pago se inyecta en memoria; el `fetch` de Node y las rutas de Chrome bloquean orígenes externos. Chrome comprueba además la selección de Visa y el rechazo sin voucher en la interfaz. No se usa una pasarela real ni se incorporó simulación al código de producción.

La ejecución aprobó Proveedor con una reserva, una captura y exactamente un pago; rechazo sin llamadas a MP de Servicio asociado, Impuesto y Préstamo; captura de Servicio histórico rechazada sin llamadas; registro manual Visa con voucher para las cuatro categorías, sin transacciones directas; rechazo sin voucher; bloqueo y conciliación de una captura incierta; conciliación y cancelación de una autorización histórica sintética; y protección del tipo durante una operación abierta. Al cambiar Proveedor a Servicio entre prevalidación y RPC, la RPC rechazó la reserva sin crear transacción ni llamar a crear el pago; la consulta simulada de cuenta ya se había producido. Durante la captura, el cambio de categoría fue rechazado por el bloqueo de operación abierta. Las ocho obligaciones históricas y sus ocho transacciones se compararon completas antes y después y permanecieron idénticas.

La prueba deja datos sintéticos nuevos identificados como `Prueba integrada`, incluidos pagos, transacciones y vouchers, para conservar el rastro; no deben confundirse con operaciones reales. Las ejecuciones previas de la misma prueba también dejaron datos sintéticos. No se eliminaron datos históricos.

| CP | Resultado y alcance de la evidencia |
| --- | --- |
| 01 | Aprobado: autorización de Proveedor con frontend de servicio, backend, RPC local y MP simulado. |
| 02 | Aprobado: visualización por asistente en integración en memoria y evidencia visual anterior; estado persistido confirmado en la nueva prueba local. |
| 03 | Aprobado: captura sin tarjeta mediante frontend de servicio, backend, RPC local y MP simulado. |
| 04 | Aprobado: obligación pagada y exactamente un pago en Supabase local real. |
| 05 | Aprobado: cancelación de autorización histórica sintética en Supabase local; flujo general cubierto también en integración en memoria. |
| 06 | Aprobado: rechazo de pasarela en integración en memoria anterior. |
| 07 | Aprobado: vencimiento en integración en memoria, suite de base y evidencia visual anteriores. |
| 08 | Aprobado: captura incierta, bloqueo y conciliación en Supabase local con MP simulado. |
| 09 | Aprobado: respuesta perdida y recuperación en integración en memoria anterior; captura incierta y conciliación comprobadas también en Supabase local. |
| 10 | Aprobado: doble clic y solicitudes duplicadas en integración en memoria anterior; unicidad de pago en Supabase local. |
| 11 | Aprobado: registro manual rechazado durante operación incierta en Supabase local; cobertura visual previa. |
| 12 | Aprobado: restricciones de rol en integración en memoria y suite de base anteriores; la nueva prueba autentica ambos roles reales. |
| 13 | Aprobado: persistencia entre sesiones en integración en memoria anterior; persistencia de operaciones comprobada en Supabase local. |
| 14 | Aprobado: registro manual con voucher en cuatro categorías en Supabase local, sin transacciones directas; Chrome comprueba Visa y ausencia de voucher. |
| 15 | Aprobado con evidencia visual previa en escritorio y móvil, modos claro y oscuro. No se repitió la auditoría visual ni se probó cámara física. |
| 16 | Aprobado: rechazos por categoría sin ninguna llamada a MP en la prevalidación; RPC de reserva y captura verificadas contra categoría no elegible, incluida carrera de reserva. |

Para repetir, iniciar la app en `127.0.0.1:5173`, obtener de `supabase status -o json` las claves **locales**, comprobar `API_URL` y el host y puerto de `DB_URL` (`127.0.0.1:55322/postgres`), y pasarlas solo en el entorno del proceso como `LOCAL_TEST_API_URL`, `LOCAL_TEST_DB_URL`, `LOCAL_TEST_ANON_KEY` y `LOCAL_TEST_SERVICE_KEY`. Ejecutar `node e2e/pago-directo-local.mjs`; si hace falta, indicar Chrome con `PLAYWRIGHT_CHROMIUM_EXECUTABLE`. Requiere `.env.test.local` con las cuentas sintéticas y `.env.local` configurado para Supabase local. Nunca imprimir ni versionar claves.

Riesgo residual: la comprobación preliminar no bloquea la categoría durante la consulta de cuenta; la RPC vuelve a comprobar bajo bloqueo antes de crear o iniciar la operación. La consulta de cuenta puede ocurrir si la categoría cambia entre ambas comprobaciones, pero la mutación financiera queda rechazada. La prueba no reproduce la tokenización real del Brick; no se hicieron cobros. Permanecen los avisos previos de chunk >500 kB y dos vulnerabilidades altas de dependencias.

## Integración 3.4.C.1.B — registro histórico del resultado parcial

- Base `origin/main`: `b3f8d189f99044f7d02d87513fc9f50363eab12c`. Backend integrado: `2aba0be070fd632406dc44dbd006a36d649a77f9`. Frontend contiene ese backend y la base de main.
- CP16: el servicio consulta `recibos.tipo` antes de cualquier llamada a Mercado Pago para reservas y capturas; las RPC mantienen sus controles atómicos. La prueba focalizada detectó dos llamadas previas y pasa con cero. Cancelación y conciliación histórica siguen disponibles.
- Supabase local `127.0.0.1:55322`: se aplicó solo `20261213000014_pago_directo_categoria.sql`; la 13 ya estaba aplicada. Respaldo íntegro legible en `.worktrees/pre_3_4_c_1_b.dump` (contiene datos locales, no versionar). Las ocho obligaciones `Prueba 3.4.B` y sus ocho transacciones conservan las mismas huellas antes y después.
- Validación: aplicación 153/153; base PGlite 65/65; build correcto, con aviso previo de chunk >500 kB. Integración de servicio y endpoint con Mercado Pago simulado: 11/11; pruebas focalizadas de backend: 12/12. E2E de navegación en Chrome local aprobado para ambos roles; no cubre pagos.
- CP01–CP13 cuentan con pruebas integradas en memoria o evidencia previa; CP14 con suite de base y evidencia previa; CP15 con evidencia visual previa. Estas evidencias no sustituyen la ejecución completa de CP01–CP16 sobre Supabase real con Mercado Pago simulado. CP16 está validado en el endpoint con repositorio simulado y en RPC con PGlite, pendiente de prueba integrada real. El control preliminar de categoría no mantiene un bloqueo durante la consulta externa; la RPC vuelve a comprobarla atómicamente antes de reservar o capturar.
- Pendiente: E2E focalizado de pagos y ejecución integral CP01–CP16 con Supabase local real y Mercado Pago simulado; no declarar GO para actualizar los PR hasta completarlos. No se alteraron las transacciones históricas inciertas.

## Estado y commits locales de la entrega anterior

- Backend: `feat/direct-payment-backend`, commit `42e134999592f01834249290205dbf16a4acf16b`; worktree `C:/Users/diego/OneDrive/Escritorio/Final Agile/sistemapagos_castillo/.worktrees/backend`.
- Frontend: `feat/direct-payment-frontend`, commit `11332460d02b1ca5d11c4c6b09dce154175ef9a7`; worktree `C:/Users/diego/OneDrive/Escritorio/Final Agile/sistemapagos_castillo`.
- Ambos PR permanecen en borrador; no se ha hecho push, merge, rebase ni despliegue. El frontend todavía no incorpora el commit nuevo del backend.

## Cambios

La causa era que se comprobaba la asociación con proveedor, pero no `recibos.tipo`. La nueva migración valida categoría Proveedor al reservar y capturar, protege el tipo durante operaciones abiertas y conserva conciliación y cancelación de operaciones históricas. El frontend limita nuevas autorizaciones y capturas a Proveedor, conserva el seguimiento de operaciones previas y mantiene el registro manual.

En la base local se encontraron ocho obligaciones llamadas Prueba 3.4.B por S/5, todas Servicio; hay transacciones sandbox con resultado incierto. No se alteraron ni desbloquearon.

## Validaciones ya realizadas

- Frontend: `npm.cmd test`, 152/152; `npm.cmd run build`, exitoso con aviso de chunk superior a 500 kB.
- Backend: `npm.cmd test`, 128/128; `npm.cmd run test:db`, 65/65; build exitoso.
- Chromium con datos sintéticos y tráfico externo bloqueado: escritorio y móvil, elegibilidad, registro manual, voucher obligatorio, seguimiento y vista operativa. La cámara física no se probó.
- CP16 parcial: se probaron cero llamadas de creación o captura tras el rechazo simulado. El servicio todavía consulta la cuenta de Mercado Pago antes de comprobar categoría; esa consulta externa no inicia un cobro.
- No se han ejecutado pruebas integradas de ambos commits juntos. Las pruebas se realizaron antes de los commits sobre los mismos cambios.

## Pendientes registrados en la entrega anterior

1. Revisar CP16 y decidir si la consulta externa de cuenta debe producirse después de una comprobación previa de categoría.
2. Aplicar y verificar `supabase/migrations/20261213000014_pago_directo_categoria.sql` solo en el entorno local apropiado. **No está aplicada**; la base local existente conserva la lógica anterior.
3. Integrar el commit backend en la rama frontend manteniendo la cadena de PR, con la autorización que corresponda, y ejecutar las pruebas integradas y el build.
4. Revisar las transacciones inciertas mediante los mecanismos seguros existentes, sin desbloqueos arbitrarios ni cobros reales.
5. Reevaluar el GO/NO-GO antes de publicar. No se ha autorizado push ni despliegue.

Las evidencias visuales locales están en `.playwright-mcp/` y no forman parte de los commits. Los archivos `.env` y credenciales no se incluyeron en los commits de código.
