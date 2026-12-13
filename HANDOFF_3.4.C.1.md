# Handoff 3.4.C.1 — pagos directos solo a proveedores

## Integración 3.4.C.1.B — resultado parcial

- Base `origin/main`: `b3f8d189f99044f7d02d87513fc9f50363eab12c`. Backend integrado: `2aba0be070fd632406dc44dbd006a36d649a77f9`. Frontend contiene ese backend y la base de main.
- CP16: el servicio consulta `recibos.tipo` antes de cualquier llamada a Mercado Pago para reservas y capturas; las RPC mantienen sus controles atómicos. La prueba focalizada detectó dos llamadas previas y pasa con cero. Cancelación y conciliación histórica siguen disponibles.
- Supabase local `127.0.0.1:55322`: se aplicó solo `20261213000014_pago_directo_categoria.sql`; la 13 ya estaba aplicada. Respaldo íntegro legible en `.worktrees/pre_3_4_c_1_b.dump` (contiene datos locales, no versionar). Las ocho obligaciones `Prueba 3.4.B` y sus ocho transacciones conservan las mismas huellas antes y después.
- Validación: aplicación 153/153; base PGlite 65/65; build correcto, con aviso previo de chunk >500 kB. Integración de servicio y endpoint con Mercado Pago simulado: 11/11; pruebas focalizadas de backend: 12/12. E2E de navegación en Chrome local aprobado para ambos roles; no cubre pagos.
- CP01–CP13 cuentan con pruebas integradas en memoria o evidencia previa; CP14 con suite de base y evidencia previa; CP15 con evidencia visual previa. Estas evidencias no sustituyen la ejecución completa de CP01–CP16 sobre Supabase real con Mercado Pago simulado. CP16 está validado en el endpoint con repositorio simulado y en RPC con PGlite, pendiente de prueba integrada real. El control preliminar de categoría no mantiene un bloqueo durante la consulta externa; la RPC vuelve a comprobarla atómicamente antes de reservar o capturar.
- Pendiente: E2E focalizado de pagos y ejecución integral CP01–CP16 con Supabase local real y Mercado Pago simulado; no declarar GO para actualizar los PR hasta completarlos. No se alteraron las transacciones históricas inciertas.

## Estado y commits locales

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

## Pendientes

1. Revisar CP16 y decidir si la consulta externa de cuenta debe producirse después de una comprobación previa de categoría.
2. Aplicar y verificar `supabase/migrations/20261213000014_pago_directo_categoria.sql` solo en el entorno local apropiado. **No está aplicada**; la base local existente conserva la lógica anterior.
3. Integrar el commit backend en la rama frontend manteniendo la cadena de PR, con la autorización que corresponda, y ejecutar las pruebas integradas y el build.
4. Revisar las transacciones inciertas mediante los mecanismos seguros existentes, sin desbloqueos arbitrarios ni cobros reales.
5. Reevaluar el GO/NO-GO antes de publicar. No se ha autorizado push ni despliegue.

Las evidencias visuales locales están en `.playwright-mcp/` y no forman parte de los commits. Los archivos `.env` y credenciales no se incluyeron en los commits de código.
