# Handoff 3.7.A — validación Sandbox

## Evidencia manual aportada por el usuario

El usuario informó la siguiente prueba; no fue repetida ni verificada independientemente durante esta sesión:

- Obligación `DEMO-RIOS-VALIDACION`; proveedor `Rios Sandbox`; código `SANDBOX-VALIDACION`; importe S/ 5.00, moneda PEN.
- El gerente autorizó mediante el Card Payment Brick oficial en una sesión independiente de la del asistente. La reserva quedó confirmada y el asistente ejecutó la captura.
- Payment ID `1357084579`: estado interno `aprobada`, fase `confirmada`; Mercado Pago `approved`, detalle `accredited`, `captured: true`.
- Según la evidencia aportada, existe exactamente un registro en `public.pagos` y la obligación quedó pagada.

Esta evidencia corresponde a Sandbox, no demuestra acreditación de dinero real ni habilitación comercial en producción. No se repitió la transacción.

## Comprobaciones propias

Al iniciar, la rama local `feat/payment-sandbox-validation` estaba en `b4467fa`, igual que las referencias locales `main` y `origin/main`; no se consultó el remoto. Había un directorio `.worktrees/` sin seguimiento que se preservó. La situación de migraciones y despliegue de producción es información aportada por el usuario, no una comprobación propia.

La evaluación documental de Mercado Pago y la propuesta de habilitación están en [PREPARACION_FINANCIERA.md](docs/demo/PREPARACION_FINANCIERA.md). Las pruebas ejecutadas y sus límites deben consultarse en el informe de entrega de esta sesión.

## Continuación: bloqueo y validación local

La pantalla de autorizaciones ahora excluye una obligación cuando la API ya devuelve una reserva vigente, aunque la lectura del recibo todavía no la refleje. Si las lecturas de una misma operación discrepan sobre su fase, la interfaz presenta un estado por conciliar y no ofrece cancelar. Estas medidas complementan el bloqueo persistido del backend y no lo reemplazan. No se modificaron las garantías de base de datos ni se realizaron transacciones Sandbox adicionales.

Con datos sintéticos y respuestas controladas, el E2E aislado de pago directo pasó en Chrome, incluyendo las dos discrepancias anteriores y la captura incierta en la misma sesión. Las pruebas focalizadas de servicio y conciliación pasaron (27 pruebas). `npm test` pasó (182 pruebas), y `npm run build` pasó con el aviso existente de tamaño de chunk. El E2E aislado de notificaciones pasó con Vite iniciado en el puerto esperado; no equivale a un recorrido con Supabase. React Router y React Router DOM se actualizaron de 7.18.4 a 7.18.5; `npm audit` informó cero vulnerabilidades después de instalar.

### Recorridos reales con Supabase local

Docker estaba detenido y no fue posible ejecutar estos recorridos. Todos los elementos siguientes quedan **no ejecutados**; las pruebas aisladas no acreditan su funcionamiento integral.

| Rol | Recorridos | Estado |
| --- | --- | --- |
| Gerente | Inicio y autenticación; obligaciones y filtros; proveedores activos e inactivos | No ejecutado |
| Gerente | Medios de pago; gestionar autorizaciones; préstamos | No ejecutado |
| Gerente | Panorama y gráficos; reportes; configuración; historial; permisos; navegación y formularios | No ejecutado |
| Asistente | Autenticación e inicio; crear, editar y eliminar obligaciones; búsquedas y filtros; proveedores | No ejecutado |
| Asistente | Obligaciones futuras y vencidas; registro manual; vista previa de comprobantes | No ejecutado |
| Asistente | Pago directo con reserva simulada y sin autorización; exclusión de pagadas | No ejecutado |
| Asistente | Préstamos; restricciones de acceso; notificaciones | No ejecutado |

La prueba física en iPhone sigue bloqueada: el frontend exige hostname `localhost` o `127.0.0.1`, y el backend exige Supabase en loopback local. Abrir una dirección LAN o un túnel no satisface esas restricciones. No se deben relajar las barreras financieras ni publicar Studio o claves privadas para intentar esa prueba.

### Validación final del Tech Lead

- `npm test`: 182 de 182 pruebas aprobadas.
- Build: aprobado, con el aviso de tamaño de chunk.
- Pruebas focalizadas de pago directo e integración: 30 de 30 aprobadas.
- `npm audit --omit=dev`: cero vulnerabilidades.
- `git diff --check`: aprobado.
- E2E aislados de pago directo, rutas, formularios, proveedores y notificaciones: aprobados.

Los E2E aislados usan datos o servicios controlados; no sustituyen los recorridos reales con Supabase local enumerados arriba. Permanecen sin verificar en navegador con base real la reserva incierta después de recargar y la rehabilitación tras conciliación definitiva sin cobro.

## Continuación del 14 de diciembre: Supabase local

- La instancia principal local en `127.0.0.1:55321` está operativa y registra las 18 migraciones, de `20261210000001` a `20261215000018`. La evidencia `DEMO-RIOS-VALIDACION` permanece: obligación pagada, transacción Sandbox `1357084579` aprobada y confirmada, proveedor `approved/accredited`, `captured=true` y un pago vigente. Esta es evidencia persistida local; no se consultó de nuevo al proveedor.
- En Chrome, ambos roles completaron cinco ingresos y cierres, recuperación de sesión y comprobaciones de latencia de autenticación y rol. Se visitaron con Supabase real las páginas principales y rutas por rol: gerente (dashboard, obligaciones, proveedores, préstamos, configuración, medios, autorizaciones, panorama y reportes), asistente (dashboard, obligaciones, proveedores, préstamos, configuración, medios y formularios nuevos). Se verificaron redirecciones para rutas restringidas. Es una comprobación de carga y acceso, no una validación integral de cada función o filtro.
- Una reserva incierta sintética persistida en Supabase bloqueó Autorizar para gerente y Pagar y registro manual para asistente antes y después de recargar. La API de listado se simuló vacía y se bloquearon mutaciones de red. En una transacción SQL temporal revertida, la base rechazó una segunda reserva y un pago manual con `pago_en_proceso`, conservando una sola operación abierta.
- Para una obligación sintética separada se simuló la respuesta de conciliación cancelada llamando directamente a `directo_aplicar` en la base local desde el interceptador de prueba. Autorizar volvió a habilitarse en la misma sesión y después de recargar; la base registró fase cancelada y cero pagos. Esta prueba no ejercitó el manejador HTTP de conciliación ni al proveedor real.
- La integración local con proveedor simulado aprobó reserva/captura sintéticas, bloqueo del pago manual durante captura incierta, conciliación, restricciones de categoría y concurrencia. El último paso de navegador falló porque el script busca `Confirmar pago` antes del paso actual `Revisar pago`; no se atribuye el fallo a la aplicación. La prueba conservó el histórico, y dejó datos sintéticos locales sin borrarlos.
- Pendiente validar integralmente búsquedas y filtros, activos/inactivos, historial y permisos, operaciones de creación/edición/eliminación, vista previa y registro manual completo, notificaciones, gráficos y reportes. La prueba física del Brick en iPhone sigue pendiente. React Router 7.18.5 superó las comprobaciones de navegación y rutas anteriores; no constituye una regresión integral.
- No se realizaron llamadas financieras externas, migraciones remotas ni pagos reales. Se preservaron las dos instalaciones locales y los worktrees. **NO-GO** para publicar hasta completar los recorridos pendientes; **NO-GO independiente** para pagos reales.

## Continuación: revisión de comprobantes y recorridos funcionales

- `e2e/pago-directo-local.mjs` se adaptó al paso «Revisar pago». Con Supabase local y proveedor en memoria, pasó la prueba completa: exige comprobante, presenta la vista previa sin subir ni registrar y confirma un solo pago manual sintético. El histórico comprobado no cambió. No hubo llamadas financieras externas.
- En navegador, el asistente creó y editó la obligación sintética `PRUEBA-F9A6FC6A`; verificó búsqueda y filtros por categoría, vista previa del comprobante antes de confirmar, un único pago manual persistido por S/ 24.00 y exclusión de la lista operativa. También creó un préstamo sintético de dos cuotas y editó ambas de S/ 31 a S/ 32, comprobando la persistencia. Los accesos a autorizaciones, reportes y estadísticas redirigieron a obligaciones. En notificaciones se verificó que el asistente no puede cambiar la preferencia del gerente; no se envió ningún aviso real.
- En navegador, el gerente seleccionó otro mes del gráfico y cambió el detalle correspondiente. Descargó un PDF mensual válido que contiene la empresa y el importe del pago sintético. Se comprobó además la integridad persistida de `DEMO-RIOS-VALIDACION`: confirmada y un pago vigente.
- La interfaz reserva la creación y edición de proveedores al asistente, no al gerente. La pantalla de medios permite alta y cambio de estado, pero no ofrece edición de los datos de un medio existente. No se cambiaron estos permisos ni se implementó una función nueva.
- Las suites completas aprobadas anteriormente no se repitieron porque solo cambió la prueba E2E. La prueba afectada pasó y `git diff --check` no reportó errores. La prueba física del Brick en iPhone sigue pendiente y no autoriza afirmar validación móvil. Pagos reales permanecen en **NO-GO**.

### Cierre posterior: historial y administración

La comprobación posterior encontró que el menú del gerente llevaba a un módulo pendiente. Se conectó la ruta a una consulta de los campos de historial autorizados por RLS, sin `detalle`, con límite visible de 200 movimientos. En Chrome y Supabase local un evento sintético apareció al gerente y el asistente fue redirigido. Esta corrección de aplicación motivó una nueva ejecución de `npm test` (182/182), build (aprobado con aviso de chunk), E2E focalizado de historial, E2E aislado de rutas y `git diff --check` (aprobados).

Con la cuenta asistente, un proveedor sintético se creó, editó, desactivó y reactivó, con persistencia tras recargar; el selector de obligaciones omitió el proveedor inactivo. La cuenta gerente consultó y filtró proveedores sin permisos para esas operaciones. Con gerente, un medio administrativo sintético se creó, desactivó y reactivó, conservando su estado tras recargar. La pantalla no ofrece edición de los datos de un medio existente; queda sin ejecutar ese requisito. La preferencia de notificaciones se verificó desde asistente sin enviar a dispositivos; la activación real de dispositivos no se repitió.

La declaración anterior de que solo cambió una prueba y la valoración de publicación previa deben leerse con esta continuación: también cambió la aplicación para reparar Historial y se ejecutaron las suites finales indicadas. La validación física del Brick y la habilitación de pagos reales siguen sin aprobarse.

La edición de datos de medios administrativos queda aceptada por el usuario como mejora posterior y no bloquea por sí sola la publicación de las mejoras generales. Esta decisión no aprueba la validación financiera en iPhone ni la habilitación de pagos reales.
