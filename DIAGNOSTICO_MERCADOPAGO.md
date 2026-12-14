# Diagnóstico y recuperación de pagos directos

## Contrato y límites de la evidencia

El Card Payment Brick aporta token, método, cuota, emisor opcional y pagador; el servidor toma el importe del recibo y añade `capture: false` y una referencia externa generada internamente. `issuer_id` se convierte a cadena; la identificación se envía solo si el Brick aporta tipo y número. La clave de idempotencia es el UUID de la operación almacenada. El endpoint valida una sola cuota y un correo; esas restricciones locales pueden rechazar formatos que el proveedor admita. La documentación oficial incluye los campos mínimos y la captura diferida, pero eso no prueba la aceptación de una tarjeta, cuenta o configuración concreta en producción.

Fuentes: [crear pago](https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-api-payments/create-payment/post), [envío desde Card Payment Brick](https://www.mercadopago.com.pe/developers/es/docs/checkout-bricks/card-payment-brick/payment-submission), [integración con tarjeta](https://www.mercadopago.com.pe/developers/es/docs/checkout-api-payments/integration-configuration/card/integrate-via-core-methods).

La credencial, el token del Brick, la cuenta, permisos y medio deben corresponder al mismo entorno. Sandbox no demuestra que producción tenga las mismas habilitaciones, reglas antifraude o soporte para una tarjeta concreta. El diagnóstico de identidad y el resultado de payment_methods no demuestran que esta solicitud haya sido aceptada. Entre las hipótesis están validación de datos, permisos específicos de pagos, token o medio incompatible, configuración de captura diferida y fallos del proveedor o comunicación. No hay evidencia para elegir una de ellas en la operación existente. La referencia oficial documenta, por ejemplo, el código 2077 para captura diferida no compatible; no consta que se haya recibido.

## Logs

Buscar `mercadopago_diagnostico` en los logs protegidos de Vercel. Ejemplo sintético:

```text
mercadopago_diagnostico {"etapa":"respuesta_http","operacion":"reserva","clasificacion":"validacion","http":400,"codigo_mp":"bad_request","causas":[205],"request_id":"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"}
```

Las clasificaciones describen el error de transporte o proveedor, no la certeza financiera. Las causas se limitan a códigos numéricos cortos y a un conjunto cerrado de códigos textuales; los códigos textuales desconocidos se omiten. No se registran mensajes ni cuerpos. El request ID solo se conserva si cumple el formato hexadecimal permitido. Los logs nuevos no recuperan el contenido descartado antes del despliegue. HTTP inválido o respuesta no JSON puede impedir conocer el código del proveedor.

## Recuperación de la operación existente

1. Mantener el bloqueo y no repetir la reserva ni ejecutar capturas o cancelaciones. Recopilar mediante acceso autorizado de solo lectura el request ID, referencia externa, fecha aproximada, importe, moneda, collector y entorno, sin compartir datos de tarjeta o credenciales.
2. Buscar el request ID en logs históricos disponibles de Vercel y solicitar a soporte de Mercado Pago el resultado definitivo usando ese ID y la referencia externa. Una búsqueda vacía no demuestra que no hubo autorización o cobro; pedir confirmación expresa y evidencia del proveedor.
3. Con credenciales manejadas únicamente por un operador autorizado, consultar los endpoints oficiales de solo lectura: [buscar pagos por referencia](https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-api-payments/search-payments/get) y, si se obtiene un ID, [obtener pago](https://www.mercadopago.com.pe/developers/es/reference/online-payments/checkout-api-payments/get-payment/get). No poner tokens en comandos visibles, URL, logs ni tickets. Contrastar ID, collector, referencia, importe, moneda, `live_mode`, estado y `captured`; revisar también la evidencia del proveedor y los movimientos de la cuenta por los canales oficiales.
4. Si existe un pago inequívoco, conservar evidencia verificable y definir con los responsables el tratamiento mediante el flujo de conciliación existente, después de revisar sus efectos. Si soporte confirma definitivamente ausencia, conservar la confirmación y acordar un procedimiento controlado y autorizado para resolver el bloqueo; no hay una liberación automática segura basada en búsqueda vacía. Si persiste cualquier contradicción o duda, mantener la transacción incierta y escalar a soporte.

Este procedimiento no modifica producción. No usar la acción de conciliación de la aplicación durante la investigación de solo lectura: dicha acción puede actualizar la transacción.
