# Handoff de 3.4.B para 3.4.C

La rama `feat/direct-payment-backend` parte de `3514ffb2717353ee72d1473bbcd53025546fa1f7`, el squash del PR #9 en `main`. Desde una copia limpia del repositorio, crea la rama de 3.4.C a partir del backend publicado.

```powershell
git fetch origin
git switch --no-track -c feat/direct-payment-frontend origin/feat/direct-payment-backend
```

## Alcance de la demostración

Supabase local y Checkout API Payments Sandbox de Ríos. El gerente reserva el importe completo de una obligación elegible. El asistente captura esa misma autorización. El gerente puede cancelar una reserva sin capturar. Las sesiones son independientes y usan Supabase Auth. La Public Key de prueba sirve para inicializar el componente oficial en la siguiente etapa.

La etapa 3.4.A.5 confirmó una captura y una cancelación en Sandbox de Ríos. Sus IDs quedan como evidencia en el handoff de la PoC. La búsqueda por referencia omitió incluso un pago conocido y confirmado por GET. La etapa 3.4.B mantiene el bloqueo ante una búsqueda vacía o ambigua. La demostración de producción tiene veredicto NO-GO.

## Reconciliación de migraciones 00013 y 00014

Ensayo con Supabase CLI 3.5.0 en una instancia local aislada: se aplicaron y registraron 00001–00012 y 00015–00018; después se añadieron los archivos 00013 y 00014 al directorio local de migraciones. El dry-run de `db push --include-all --skip-vault` identificó exclusivamente esos dos archivos. La ejecución los aplicó y registró; `migration list` mostró las 18 versiones coincidentes y un segundo dry-run informó `upToDate: true` y lista vacía. Las filas sintéticas completas de proveedores, recibos, pagos, suscripciones y eventos fueron idénticas antes y después. Se verificaron permisos y triggers, edición de proveedor, pago manual, evento push y reserva push idempotente. El ensayo no inspeccionó producción ni prueba la compatibilidad con modificaciones no conocidas de su esquema.

### Procedimiento para producción — pendiente de autorización

Usar PowerShell desde la raíz de este worktree, con los 18 archivos revisados y Supabase CLI 3.5.0. El operador debe obtener el identificador exacto del proyecto productivo por un canal confiable y asignarlo a `$projectRef`; no utilizar un enlace implícito ni una URL con credenciales en la línea de comandos. Confirmar que el interruptor de pagos directos esté desactivado. Preparar y verificar un respaldo recuperable y acordar una ventana y responsable de recuperación antes de cualquier aplicación.

1. Consultar el historial sin modificarlo:

   ```powershell
   $projectRef = '<REFERENCIA_PRODUCTIVA_VERIFICADA>'
   npx.cmd --yes supabase@3.5.0 migration list --remote=$projectRef
   ```

2. Comparar el resultado con los archivos locales y el esquema real. Proceder solo si están registradas exactamente las versiones esperadas, faltan 20261211000013 y 20261213000014, y se ha confirmado que sus cambios SQL nunca se aplicaron manualmente. Si hay discrepancias, migraciones adicionales no revisadas o evidencia de aplicación parcial, detenerse y diagnosticar; no marcar versiones como aplicadas para ocultar diferencias.
3. Ejecutar el dry-run y comprobar que el destino es el proyecto identificado y que la lista contiene **solo** los dos archivos esperados:

   ```powershell
   npx.cmd --yes supabase@3.5.0 db push --remote=$projectRef --include-all --skip-vault --dry-run
   ```

4. Tras la autorización explícita de producción y únicamente si el dry-run coincide, aplicar con los mismos parámetros:

   ```powershell
   npx.cmd --yes supabase@3.5.0 db push --remote=$projectRef --include-all --skip-vault --yes
   ```

5. Verificar las 18 versiones, ausencia de pendientes y funcionamiento de proveedores, pagos manuales y push mediante comprobaciones acordadas sin iniciar cobros:

   ```powershell
   npx.cmd --yes supabase@3.5.0 migration list --remote=$projectRef
   npx.cmd --yes supabase@3.5.0 db push --remote=$projectRef --include-all --skip-vault --dry-run
   ```

   El historial debe mostrar las 18 versiones locales coincidentes y el dry-run ninguna migración pendiente. Conservar la salida, contrastar permisos, funciones y triggers y comparar los datos y métricas de control con el estado anterior.

6. Ante errores, interrupción, cambios inesperados o discrepancias, detener la operación y mantener desactivados los pagos directos. Inspeccionar historial y esquema antes de reintentar: una ejecución pudo completar alguna migración aunque se haya perdido la respuesta. Si es necesaria una restauración, seguir el procedimiento probado de recuperación desde el respaldo con el responsable; no ejecutar `db reset` ni `migration repair` en producción como solución automática. Usar `migration repair` solo tras verificar por separado el estado real del esquema y aprobar una reconciliación específica.

Las cuotas de préstamos se excluyen de esta modalidad. Su registro manual aplica reglas adicionales de orden, mora y fechas. Para la demo, crear una obligación sintética ordinaria, pendiente, en PEN, asociada al UUID del proveedor Ríos en Supabase local.

## Preparación local

1. Desde la raíz, usar `npm ci` si faltan dependencias y `npm run setup:local` para preparar Supabase, aplicar las migraciones y disponer de las cuentas de demostración. Si el stack ya está preparado, `npx.cmd --yes supabase@3.5.0 migration up` aplica las migraciones pendientes al stack local. Verificar que el destino sea `127.0.0.1:55322`.
2. Confirmar en el panel que la Public Key y el Access Token provienen de las credenciales de prueba de la misma aplicación de Ríos. Guardar las credenciales privadas fuera del repo y cargarlas en el proceso de desarrollo. La clave `service_role` debe corresponder al Supabase local. Usar `.env.local` exclusivamente para los valores públicos del repositorio.
3. Arrancar `npm run dev` con la configuración del servidor. Usar las cuentas de `.env.test.local` en sesiones separadas. Usar exclusivamente el componente oficial de Mercado Pago para introducir datos de tarjeta y obtener un token de un solo uso.

| Variable del servidor | Valor local |
| --- | --- |
| `DIRECT_PAYMENTS_ENABLED` | `true` habilita reserva, captura y cancelación únicamente en el entorno sandbox local; cualquier otro valor o ausencia las bloquea. Las consultas y la conciliación permanecen disponibles. |
| `SUPABASE_URL` (o `VITE_SUPABASE_URL`) | `http://127.0.0.1:55321` |
| `VITE_SUPABASE_ANON_KEY` | Clave pública de la instancia local |
| `SUPABASE_SERVICE_ROLE_KEY` | Clave de servicio de la instancia local |
| `MP_RIOS_PROVEEDOR_ID` | UUID del proveedor Ríos en `proveedores`, activo y asociado al recibo |
| `MP_RIOS_SANDBOX_COLLECTOR_ID` | ID esperado de la cuenta de prueba, confirmado con Ríos |
| `MP_RIOS_SANDBOX_ACCESS_TOKEN` | Access Token `TEST-` de esa aplicación |
| `VITE_MP_RIOS_SANDBOX_PUBLIC_KEY` (nombre propuesto para 3.4.C) | Public Key de prueba que leerá el frontend |

En Supabase local, inicia sesión como gerente y crea o activa a Ríos en Proveedores. Copia el UUID de su fila en `public.proveedores` a `MP_RIOS_PROVEEDOR_ID`. Crea una obligación sintética pendiente, sin préstamo y en PEN para ese proveedor. Usa dos perfiles de navegador para separar las sesiones de gerente y asistente. Carga las variables privadas en el proceso de Vite y la Public Key en `.env.local`. Reinicia Vite al cambiar la configuración. La API exige Supabase local en `localhost` o `127.0.0.1`, con puerto `55321`.

## Contrato HTTP para 3.4.C

Todas las llamadas usan `Authorization: Bearer <access_token de Supabase>` y las escrituras usan `Content-Type: application/json`.

| Método y ruta | Dato de entrada | Gerente | Asistente |
| --- | --- | --- | --- |
| `GET /api/pago-directo` | Lista de reservas autorizadas vigentes | Sí | Sí |
| `GET /api/pago-directo?id=<UUID>` | Transacción por ID | Sí | Sí |
| `GET /api/pago-directo?reciboId=<ID>` | Hasta 20 transacciones del recibo, de más reciente a más antigua. Útil tras perder una respuesta | Sí | Sí |
| `POST /api/pago-directo` | `{ accion: "reservar", reciboId, tarjeta }` | Sí | — |
| `POST /api/pago-directo` | `{ accion: "capturar", transaccionId }` | — | Sí |
| `POST /api/pago-directo` | `{ accion: "cancelar", transaccionId }` | Sí | — |
| `POST /api/pago-directo` | `{ accion: "conciliar", transaccionId }` | Sí | Sí |

Para elegir una obligación, el gerente puede consultar `recibos` bajo RLS y mostrar las obligaciones pendientes no canceladas, sin préstamo, asociadas al proveedor de la demo. El backend vuelve a comprobar la elegibilidad. `tarjeta` admite `token`, `installments: 1`, `payment_method_id`, `issuer_id` opcional y `payer` con `email` e `identification` opcional (`type`, `number`). Enviar solo los campos indicados. El backend calcula el importe a partir del recibo.

Los `GET` sin parámetros devuelven hasta 100 reservas vigentes, con las más recientes primero. `id` es un UUID y `reciboId` es una cadena de hasta 100 caracteres. Envía como máximo uno de esos filtros. Las consultas por ID o recibo incluyen fases históricas y bloqueadas. Una sesión de otro rol carece de acceso a todas las operaciones. Las RPC de escritura se reservan a `service_role`.

Ejemplos de cuerpos para `POST /api/pago-directo` con datos ficticios.

```json
{"accion":"reservar","reciboId":"REC-DEMO","tarjeta":{"token":"TOKEN_EFIMERO","installments":1,"payment_method_id":"visa","payer":{"email":"comprador@example.test"}}}
```

```json
{"accion":"capturar","transaccionId":"00000000-0000-4000-8000-000000000001"}
```

```json
{"accion":"cancelar","transaccionId":"00000000-0000-4000-8000-000000000001"}
```

```json
{"accion":"conciliar","transaccionId":"00000000-0000-4000-8000-000000000001"}
```

Ejemplo de `200` para una reserva o para `GET /api/pago-directo?id=00000000-0000-4000-8000-000000000001`.

```json
{
  "ok": true,
  "datos": {
    "id": "00000000-0000-4000-8000-000000000001",
    "recibo_id": "REC-DEMO",
    "estado": "procesando",
    "fase": "autorizada",
    "monto": 75.50,
    "moneda": "PEN",
    "payment_id": "101",
    "proveedor_estado": "authorized",
    "proveedor_detalle": "pending_capture",
    "captured": false,
    "vence_en": "2026-12-16T15:00:00Z",
    "verificada_en": "2026-12-11T15:00:00Z",
    "ultimos4": "0000"
  }
}
```

Los demás `GET` devuelven `datos` como arreglo, incluido `{"ok":true,"datos":[]}` si no hay resultados. `payment_id`, los estados del proveedor, `captured`, las fechas y `ultimos4` pueden ser nulos antes de contar con evidencia. En un `200`, decide según `fase`. Una captura confirmada devuelve `estado: "aprobada"`, `fase: "confirmada"` y `captured: true`. Una cancelación confirmada devuelve `estado: "fallida"` y `fase: "cancelada"`.

Los errores devuelven JSON como `{"ok":false,"codigo":"resultado_incierto"}`. Las respuestas incluyen `Cache-Control: no-store`.

| HTTP | Códigos |
| --- | --- |
| `400` | `solicitud_invalida` |
| `401` | `sin_sesion` |
| `403` | `sin_acceso`, `rol_invalido` |
| `404` | `no_encontrada` en consulta por ID |
| `405` | `metodo_invalido` |
| `409` | `collector_no_verificado`, `configuracion_invalida`, `operacion_no_disponible`, `obligacion_no_disponible`, `prestamo_no_admitido`, `proveedor_no_habilitado`, `pago_en_proceso`, `transaccion_inexistente`, `rol_invalido` |
| `500` | `error_interno` |
| `503` | `configuracion_invalida` al validar el entorno, `resultado_incierto` cuando corresponde recuperar el estado |

## Integración de 3.4.C

**Gerente.** Añade Gestionar autorizaciones dentro de Configuración → Medios de pago y mantén el menú principal actual. Muestra las obligaciones elegibles e inicia el Card Payment Brick con su importe exacto. Presenta la autorización como una reserva de fondos y ofrece cancelar las reservas vigentes desde esa misma vista.

**Asistente.** Integra **Pagar** en la vista habitual de deudas pendientes cuando la obligación tenga una reserva vigente. Envía solo `accion` y `transaccionId` para capturar. Actualiza la deuda tras `fase: "confirmada"`, incluso si la confirmación llega mediante conciliación. Durante fases en curso, inciertas o vencidas con bloqueo, conserva la deuda pendiente y deshabilita los intentos de pago. Mantén el sistema visual actual de Pagos Castillo en ambas vistas.

Inicializa el SDK oficial del Brick con la Public Key de prueba. Configura `initialization.amount` con el importe visible y `customization.paymentMethods` con `minInstallments` y `maxInstallments` en `1`. En `onSubmit`, devuelve la promesa de la solicitud autenticada de reserva y construye `tarjeta` con los campos permitidos del contrato. El backend obtiene el importe del recibo. Mantén el token en memoria solo durante el envío, evita registrarlo y desmonta el Brick al cerrar la vista o cambiar de obligación. El asistente usa la reserva existente y nunca vuelve a introducir datos de tarjeta. [Renderizado del Brick](https://www.mercadopago.com.pe/developers/es/docs/checkout-bricks/card-payment-brick/default-rendering) · [Configuración de cuotas](https://www.mercadopago.com.pe/developers/es/docs/checkout-bricks/card-payment-brick/advanced-features/configure-installments).

## Persistencia y transiciones

La migración `20261211000013_pago_directo.sql` amplía `transacciones_pago` con datos del entorno, la operación, sus actores y evidencia de Mercado Pago. Las operaciones abiertas usan el índice parcial existente y bloquean el pago manual. La autorización, la captura y la cancelación guardan claves separadas y guardan el reclamo antes de enviar la mutación externa. `pagos.origen = 'pasarela'` conserva el vínculo a la transacción aprobada y registra el medio `Mercado Pago`, con comprobante nulo. El reporte existente incluye esos pagos.

| Fase | Comportamiento |
| --- | --- |
| Pendiente de autorización | Recibo elegible sin una transacción activa |
| `autorizando` | Reserva reclamada y en curso |
| `autorizada` | GET confirma `authorized/pending_capture` y `captured: false` |
| `capturando` / `cancelando` | Operación reclamada y en curso, todavía bloqueada |
| `confirmada` | GET verifica identidad e importe y confirma `approved/accredited` con captura. La base registra el pago y actualiza el recibo |
| `cancelada` / `rechazada` | Resultado definitivo del proveedor y sin captura |
| `vencida` | Límite local de captura alcanzado. El bloqueo se conserva hasta obtener evidencia definitiva |
| `vencida_confirmada` | El proveedor verificó cancelación por vencimiento |
| `incierta` | Resultado ambiguo. Mantener el bloqueo y conciliar |

La reserva parte de `autorizando`. Con evidencia de autorización pasa a `autorizada`. Desde ahí, una acción válida reclama `capturando` o `cancelando`. La confirmación de captura pasa a `confirmada`, y la cancelación o el rechazo verificados liberan la obligación. Si llega la fecha límite, la API expone `vencida` y conserva el bloqueo. La conciliación puede confirmar el resultado definitivo o mantener `incierta`, según la evidencia disponible.

## Manejo de interrupciones

Si la aplicación pierde la respuesta, mostrar el estado persistido y ofrecer conciliación. Con un Payment ID persistido, consultar ese ID. Sin ID, buscar la referencia exacta y tratar las coincidencias como candidatas que requieren una consulta por ID. Conservar el bloqueo y los identificadores de la operación hasta obtener evidencia definitiva. La interfaz no debe pedir otra tarjeta, generar otra reserva ni sugerir pago manual mientras persista el bloqueo.

Si el proveedor tampoco devuelve el ID, conservar la referencia y los Request IDs disponibles para escalar a soporte. Ante una interrupción, la base de datos retiene el estado y permite conciliar desde otro proceso. La actualización del pago y la obligación ocurre en una transacción de PostgreSQL. La llamada al proveedor ocurre fuera de esa transacción.

La conciliación se solicita de forma explícita, también después de un reinicio. Si se perdió la respuesta del POST y la búsqueda sigue vacía, el endpoint mantiene la operación bloqueada. Resolver ese caso puede requerir el panel o soporte de Mercado Pago. Si una captura o cancelación ya fue reclamada y GET todavía muestra `authorized/pending_capture`, el backend conserva la incertidumbre. La edad máxima local de la autorización es de cinco días. Vencer localmente impide capturar, pero solo la evidencia del proveedor permite liberar el bloqueo.

## Validación y veredicto

El cierre sobre el squash del PR #9 repitió las suites de aplicación y base de datos y el build. Los conteos coinciden con la ejecución anterior de 3.4.B. El `vercel.json` coincide con `origin/main` y conserva los crons de reportes (`0 10 1-3 * *`) y avisos (`0 14 * * *`). El reporte lee el pago registrado y los avisos de deuda pendiente usan el estado del recibo, que se actualiza al confirmar la captura.

| Nivel | Resultado |
| --- | --- |
| Node | 127 pruebas aprobadas. Incluye respuestas del proveedor simuladas, validación de permisos e importe, discrepancias de identidad y recuperación después de fallos |
| PGlite | 62 pruebas aprobadas. Incluye instalación y repetición de migraciones, actualización heredada, RLS, bloqueo de pagos manuales, cancelación, vencimiento y confirmación idempotente |
| Supabase local con proveedor simulado | Evidencia de la ejecución anterior de 3.4.B. Migración aplicada y reaplicada, autenticación real, PostgREST, auditoría, reporte, dos capturas concurrentes con una sola mutación, cancelación, recuperación al reinstanciar el manejador, fallo de persistencia después de la captura y búsqueda vacía que mantiene el bloqueo |
| Compilación | `npm run build` aprobada, con aviso existente de un chunk mayor que 500 kB |
| Ruta de desarrollo | En la ejecución anterior de 3.4.B, Vite respondió en `/api/pago-directo` y devolvió `503 configuracion_invalida` sin credenciales |
| Lint y tipos | El repositorio carece de scripts de lint y comprobación de tipos. Se comprobó el diff con `git diff --check` |
| Mercado Pago Sandbox externo | La evidencia de A.5 sigue siendo la referencia. La etapa B no generó transacciones externas ni usó credenciales productivas |

Las verificaciones integradas dejaron obligaciones y pagos sintéticos en el Supabase local. Los IDs y transacciones de la PoC anterior permanecen en su handoff.

**GO para integrar 3.4.C contra Supabase local con el contrato anterior.** El uso del Brick y el flujo con credenciales Sandbox reales de Ríos requieren una ejecución autorizada. **NO-GO para cobros reales.**

Queda pendiente validar de extremo a extremo el token generado por el Brick, la reserva del gerente y la captura desde otra sesión, así como la cancelación y los mensajes ante respuestas inciertas con las credenciales de prueba de Ríos. La conciliación es explícita, sin webhook ni cron de pagos directos en esta etapa.

## Referencias

- [Reservar fondos](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-payments/payment-management/make-value-reserve)
- [Capturar un pago autorizado](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-payments/payment-management/capture-authorized-payment)
- [Cancelar una reserva](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-payments/payment-management/cancel-reserve)
- [Consultar pago por ID](https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-api-payments/get-payment/get)
