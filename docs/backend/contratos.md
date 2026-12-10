# Contratos preliminares de integraciones

**Estado: borrador.** Nada de esto está implementado: no hay endpoints, webhooks, envíos ni tareas programadas. La pasarela
de pagos definitiva **no está elegida**; el contrato no depende de ninguna. Cada rama responsable añadirá sus propias
migraciones. Aquí solo se fija lo que la base ya deja listo y lo que esas ramas deben respetar.

## 1. Pagos a proveedores por pasarela

Tablas: `transacciones_pago` (la escribe **solo el servidor**, con llave de servicio) y `pagos` (`origen = 'pasarela'`).

### Iniciar (futuro endpoint protegido del servidor)

Entrada del cliente: `recibo_id`, `medio_pago_id`, `idempotency_key`. **Nada más.** El servidor:

1. Verifica la sesión del asistente (el JWT identifica a `iniciada_por = auth.uid()`; el rol se confirma con `rol_actual()`).
2. Lee la obligación y **calcula el importe** (`monto` del recibo, más mora en cuotas de préstamo). El cliente jamás envía el importe.
3. Comprueba que la obligación no esté pagada ni tenga otra operación abierta (lo garantiza el índice único `transacciones_abierta_idx`).
4. Inserta la transacción en estado `creada` con su `idempotency_key` y llama a la pasarela con esa misma clave.

| Campo | Regla |
|---|---|
| `idempotency_key` | Única (`transacciones_idem_idx`). Repetir la petición con la misma clave devuelve la misma transacción; **nunca** crea otra ni cobra dos veces. Es una clave de la **operación**, no el hash de un archivo. |
| `recibo_id` | Identifica la obligación. Solo una transacción abierta (`creada`, `procesando`, `incierta`) por obligación. |
| `iniciada_por` | Usuario autenticado que inició la operación. |
| `monto`, `moneda` | Calculados en servidor. Solo `PEN`. |
| `pasarela`, `referencia_externa` | Identificador del proveedor; único por proveedor (`transacciones_externa_idx`). |
| `estado` | Ver máquina de estados. |
| `codigo_resultado` | Código del proveedor, sin datos de tarjeta. |

### Estados: resultado financiero y conciliación son cosas distintas

`estado` es el **resultado financiero** (qué pasó con el dinero) y **no cambia al conciliar**. `conciliacion` indica si ya se contrastó con el reporte del proveedor (`pendiente`, `conciliada`, `discrepancia`, con `conciliada_en`). Una transacción conciliada conserva si fue `aprobada`, `rechazada` o `fallida`; la base rechaza conciliar algo `creada`, `procesando` o `incierta`.

```
estado:   creada ──► procesando ──► aprobada
             │            ├──► rechazada (definitivo, el proveedor lo confirmó)
             │            ├──► fallida   (error definitivo antes de que el proveedor acepte)
             │            └──► incierta  (timeout, corte, respuesta ilegible)
             └──► fallida
          incierta ──► aprobada | rechazada | fallida   (solo tras consultar al proveedor)

conciliacion: pendiente ──► conciliada | discrepancia   (solo si estado es aprobada, rechazada o fallida)
```

- **Un timeout NUNCA es un rechazo.** Deja la transacción `incierta`: sigue **abierta**, bloquea nuevos intentos sobre la obligación y obliga a consultar el estado real al proveedor (conciliación) antes de decidir. Reintentar sin conciliar podría pagar dos veces.
- `aprobada` se alcanza **solo** por confirmación autenticada del proveedor (webhook con firma verificada, o consulta directa a su API desde el servidor). Nunca por lo que diga el navegador.
- Al aprobar, una sola operación atómica del servidor crea el `pago` (`origen = 'pasarela'`, `transaccion_id`) y marca el recibo `Pagado`. El índice `pagos_vigente_idx` evita el doble pago aun con webhooks repetidos. (Esa función de confirmación se escribirá junto con la integración; no existe aún.)
- Los webhooks deben ser idempotentes: el mismo evento dos veces no cambia nada.

### Conciliación

Proceso periódico del servidor que revisa `incierta` y `procesando` antiguas contra el proveedor (resolviéndolas a `aprobada`, `rechazada` o `fallida`) y contrasta las ya resueltas contra su reporte. El resultado se guarda en `conciliacion` (`conciliada` o `discrepancia`), sin tocar `estado`. Las discrepancias se anotan en `historial` (perfil `Sistema`) y se muestran al gerente. Los pagos agrupados de varias obligaciones no están en el alcance.

### Medios de pago

`medios_pago` es lo visible (alias, marca, últimos cuatro). La referencia del proveedor (token) va en `medios_pago_secreto`, que solo lee el servidor. Nunca PAN, CVV ni credenciales bancarias. La vinculación real de una tarjeta la hace el proveedor con su propio formulario; la app no la simula.

## 2. Reporte mensual por correo (rama de reportes)

- Fuente de datos: `recibos`, `pagos` vigentes (`anulado_en is null`), `prestamos`. Reglas ya vigentes: las **obligaciones** se agrupan por fecha de vencimiento y los **pagos** por fecha efectiva de pago.
- Destinatario: `preferencias.correo_reportes` (una sola fila, la edita el gerente).
- Lectura con llave de servicio desde el servidor; nunca desde el navegador. Las cuentas de correo y sus claves son variables de entorno del servidor.
- Registro: `reportes_enviados` (migraciones 8 y 10) con estados `procesando`, `enviado`, `fallido`, `incierto` y `sin_destinatario`; lo escribe solo el servidor mediante `reservar_reporte`, `marcar_inicio_smtp` y `finalizar_reporte`; el gerente lo lee.
- Disparo: Vercel Cron (`GET /api/reporte-mensual` con `CRON_SECRET`, días 1 a 3 a las 10:00 UTC) o envío manual del gerente (`POST /api/reporte-mensual` con su token de sesión, `{ mes, solicitud }`).
- Sin correo configurado no se envía (`sin_destinatario`); `REPORT_TO` no se usa.
- Implementación, estados, límites y activación: [`reportes.md`](reportes.md).

## 3. Notificaciones push (rama de avisos)

- Fuente: obligaciones con `estado = 'Pendiente'` y `fecha_limite` igual al día de hoy en `America/Lima`, no anuladas.
- Preferencias: `preferencias.notificaciones` y `preferencias.hora_aviso`.
- Las suscripciones del navegador (`push_suscripciones` en la rama de avisos) son datos por usuario: la rama debe crear su tabla con RLS por `auth.uid()` y mantener la llave VAPID privada solo en el servidor.
- El envío lo hace una tarea programada del servidor con llave de servicio. Esta etapa no crea tablas ni código para ello.
- **Implementado en la etapa 3.3** (`api/avisos-push.js`, migración 11): además de lo anterior, excluye obligaciones con
  pago vigente o canceladas, usa una hora fija (09:00 Lima; `hora_aviso` no se usa) y las suscripciones quedan solo para
  el servidor. Detalle: [`avisos-push.md`](avisos-push.md).

## 4. Lo que el servidor puede hacer y el cliente no

Escribir `transacciones_pago` y `medios_pago_secreto`, crear pagos de pasarela, limpiar comprobantes huérfanos, leer `reportes_enviados` y asignar roles. Todo con la llave de servicio, que **nunca** va en el navegador ni en variables `VITE_*`.
