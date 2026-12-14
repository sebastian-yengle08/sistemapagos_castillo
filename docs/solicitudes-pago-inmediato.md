# Solicitudes de pago inmediato

El asistente solicita la aprobación desde la obligación del proveedor configurado. La solicitud guarda importe y destinatario, mantiene la obligación pendiente y no crea una transacción financiera. El pago manual sigue disponible. Si se registra un pago manual o se editan los datos de la obligación, la solicitud pendiente se cierra. Si se elimina una obligación sin movimientos financieros, sus solicitudes administrativas se eliminan junto con ella.

El gerente revisa las solicitudes desde Medios de pago. Puede rechazarlas o confirmar expresamente el cobro inmediato y completar el Card Payment Brick. El servidor verifica la cuenta de Mercado Pago y crea atómicamente una transacción con el importe vigente, bloqueando el recibo. Envía `POST /v1/payments` con `capture: true` y una clave de idempotencia exclusiva. Consulta después el pago por ID y verifica proveedor, referencia, importe, PEN, entorno, estado `approved`, detalle `accredited`, captura y fecha antes del registro único. Los resultados ambiguos quedan bloqueados y se recuperan mediante conciliación. Una solicitud no modifica ni concilia transacciones financieras anteriores.

El error 2072 ocurrió en una prueba productiva y sigue siendo una incertidumbre. El flujo inmediato evita el segundo PUT de captura, pero el POST también puede recibir 2072. No se ha demostrado que este cambio lo resuelva. [Referencia oficial de creación de pagos](https://www.mercadopago.com.pe/developers/en/reference/online-payments/checkout-api-payments/create-payment/post).

## Configuración

- `IMMEDIATE_PAYMENTS_MODE=true` selecciona la modalidad, muestra su historial y deshabilita nuevas reservas y capturas diferidas. Permite consultar y conciliar incluso con el interruptor cerrado.
- `IMMEDIATE_PAYMENTS_ENABLED=true` habilita nuevas solicitudes y cobros. Por defecto está cerrado. También selecciona la modalidad inmediata.
- `DIRECT_PAYMENTS_MAX_AMOUNT_PEN` fija el límite positivo por operación en soles, tanto en Sandbox como en producción.
- En producción siguen siendo necesarios `DIRECT_PAYMENTS_PRODUCTION_CONFIRMED=true`, `DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES`, `DIRECT_PAYMENTS_ALLOWED_ORIGINS` y la configuración existente de proveedor, collector, Supabase y credenciales productivas. El límite de minutos se mantiene por compatibilidad con la configuración productiva existente, aunque la modalidad inmediata no crea reservas.
- Las variables públicas Vite del entorno, proveedor y clave pública son las mismas de la integración existente. No introducir credenciales reales en pruebas locales.

## Migración y comprobaciones

La migración `20261217000020_solicitudes_pago.sql` crea una tabla administrativa y funciones exclusivas de `service_role`. Bloquea el recibo para serializar solicitud, rechazo, pago manual y aprobación. Las operaciones financieras en curso conservan el índice y bloqueo existentes. La migración no actualiza transacciones anteriores.

### Compatibilidad con la versión anterior

La versión anterior conserva los contratos de lectura, registro manual, reserva, captura y conciliación sobre 00020. En Supabase local se comprobó que las RPC anteriores permiten editar una obligación sin operaciones abiertas, registrar una reserva y confirmar su captura con evidencia sintética. La captura registró un solo pago y no creó una solicitud administrativa. Las dos operaciones inciertas sintéticas cargadas antes de 00020 conservaron todas sus columnas tras aplicarla.

El esquema nuevo amplía la protección de edición para obligaciones con operaciones abiertas, incluidas las anteriores. La interfaz anterior puede permitir un intento de editar campos como concepto, fecha o titular y recibir `pago_en_proceso` del servidor. Si se revierte solo la aplicación, conservar 00020 y mantener cerradas las mutaciones financieras. La conciliación de operaciones inmediatas iniciadas sigue requiriendo el historial de la versión nueva para operar desde Medios de pago.

Ejecutar las pruebas de base únicamente en un Supabase local aislado con las migraciones 00001 a 00020. `supabase/tests/solicitudes-pago.local.sql` se ejecuta dentro de una transacción revertida. `supabase/tests/solicitudes-pago-concurrencia.local.mjs` usa el contenedor local aislado indicado en ese archivo. Los recorridos `node e2e/solicitudes-pago-ui-aislado.mjs` y, en PowerShell, `$env:PLAYWRIGHT_DIRECT_ENGINE='webkit'; node e2e/solicitudes-pago-ui-aislado.mjs`, usan datos y Brick simulados y bloquean la red externa. Ejecutar también `npm test`, `npm run build` y `git diff --check`.

## Despliegue y primera operación autorizada

El despliegue requiere autorización expresa. Revisar el esquema y la migración con una copia local, respaldar la base y coordinar su aplicación según el procedimiento de la organización. Desplegar el backend y frontend con `IMMEDIATE_PAYMENTS_MODE=true` y `IMMEDIATE_PAYMENTS_ENABLED` ausente o distinto de `true`. Verificar configuración, estado de solicitudes, capacidad de conciliación y bloqueo de reservas. La habilitación posterior del interruptor requiere una decisión operativa independiente.

La primera operación productiva requiere autorización explícita del responsable financiero, importe pequeño dentro del límite, obligación y proveedor verificados, tarjeta del gerente y observación del resultado en Mercado Pago. Comprobar el collector y la evidencia de la operación, contrastar la obligación y el único registro de pago. Si hay timeout, respuesta ambigua o 2072, conservar el bloqueo y conciliar o investigar sin repetir el pago ni alterar las transacciones inciertas anteriores. El interruptor puede cerrarse manteniendo `IMMEDIATE_PAYMENTS_MODE=true` para consultar y conciliar.
