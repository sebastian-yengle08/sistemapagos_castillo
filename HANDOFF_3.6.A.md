# Handoff 3.6.A — avisos de vencimiento

## Alcance y estado

La activación registra la suscripción, consulta vencimientos impagos de hoy en Lima y reserva sus obligaciones para enviar un Web Push al dispositivo activado. Sin vencimientos elegibles envía la confirmación. Solo confirma la suscripción tras la aceptación del proveedor. El cron diario conserva su programación y reserva obligaciones individuales antes de agruparlas. La aceptación no garantiza visualización. No se aplicó nada en producción.

La interfaz explica la activación inmediata, la preferencia general y el aviso diario con la aplicación cerrada. Un resultado incierto se muestra como error sin afirmar que llegó; una suscripción pendiente no aparece activa.

## Evidencia

- 3.6.A.2: 42/42 pruebas focalizadas, 63/63 de seguridad de base de datos, integración con Supabase aislado y emisor simulado, build y `git diff --check` aprobados.
- 3.6.A.3: prueba de interfaz con datos y proveedor simulados en Chromium, escritorio y móvil, claro y oscuro; activación, desactivación, preferencia, estados y errores. Ocho pruebas de estado, build y `git diff --check` aprobados.
- Un segundo Supabase local independiente aplicó en orden 00013, 00014, 00015, 00016 y 00017; esas cinco versiones constaron en `supabase_migrations.schema_migrations`. En esa base, el servidor anterior omitió un resumen después de un aviso individual; el nuevo envió las tres obligaciones restantes. El proveedor fue simulado.
- Pendiente: entrega real en iPhone y PC, y comprobación de configuración y migraciones del entorno de destino. No se probaron dispositivos físicos.

## Migraciones y compatibilidad

`20261215000016_reservas_activacion.sql` requiere las estructuras de avisos de la migración 00011; 00015 no es una dependencia funcional directa, pero debe respetarse el orden de versiones y el estado real del destino. `20261215000017_reservas_cron.sql` depende de 00016. No se alteraron migraciones anteriores.

Las migraciones 00013 y 00014 están en la rama de pagos, no en este `origin/main`. Su aplicación ordenada junto con 00015–00017 funcionó en la base aislada, pero su estado, revisión y autorización en el destino no se han comprobado. Si 00015 ya está aplicada y faltan 00013/00014, hay migraciones anteriores pendientes: detener y coordinar una reconciliación revisada; no copiar, reparar el historial ni aplicar esas migraciones por cuenta propia. Las pruebas no autorizan cambios en los PR de pagos.

La migración 00016 cambia el comportamiento de reserva del servidor anterior: este puede omitir un resumen si ya envió un aviso individual ese día. El servidor nuevo requiere 00016 y 00017; desplegarlo antes de ellas causa errores de funciones inexistentes. Por tanto, no existe una transición segura con avisos activos en ambos extremos. Un resumen histórico sin integrantes no permite deduplicar por obligación: se bloquea conservadoramente para ese dispositivo y día.

## Orden de despliegue propuesto — requiere autorización posterior

1. Revisar y autorizar PR, migraciones y ventana; identificar inequívocamente proyecto Supabase, Vercel y despliegue anterior. Comprobar respaldo recuperable y variables `VITE_VAPID_PUBLIC_KEY`, `VAPID_PUBLIC_KEY` o equivalente, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, URL y clave anónima de Supabase, sin mostrar valores. Confirmar que las claves públicas coinciden.
2. Consultar historial remoto y ejecutar dry-run para el proyecto explícito, siguiendo `docs/backend/produccion-3.3.2.md`. Detener si el historial no coincide, si faltan 00013/00014 anteriores a una 00015 ya registrada, o si aparecen migraciones inesperadas. Verificar por separado el despliegue y alcance de los PR pendientes.
3. Preparar el despliegue nuevo y su revisión sin promoverlo. Coordinar una ventana sin activaciones ni envíos: deshabilitar cron del proyecto y bloquear temporalmente en el servidor todas las llamadas a `/api/avisos-push` —incluido POST directo— mediante mantenimiento o un control de acceso verificable. Comprobar que el bloqueo funciona y que terminaron las solicitudes en curso. Si no se puede impedir el acceso durante la ventana, detener el despliegue. Deshabilitar cron puede afectar también al reporte mensual; coordinarlo. No realizar merge que despliegue automáticamente antes de tener controlada la ventana.
4. Con historial reconciliado y autorización, aplicar las migraciones pendientes aprobadas en orden cronológico: 00013 → 00014 → 00015, solo si corresponde y han sido autorizadas; después 00016 → 00017. Registrar mediante el mecanismo normal de migraciones y verificar ambas versiones y objetos en el historial y la base. Nunca marcar una migración aplicada sin comprobar el esquema.
5. Promover el servidor y frontend nuevos coordinadamente, comprobar configuración y salud sin envío masivo; retirar el bloqueo y reanudar cron y activaciones. Ejecutar las pruebas físicas individuales autorizadas. Una intervención sobre producción, merge o despliegue requiere autorización expresa.

## Recuperación

Si una migración falla, detener activaciones y cron; inspeccionar historial y objetos antes de decidir. Seguir `docs/backend/produccion-3.3.2.md` para estado no aplicado, parcial o recuperación desde respaldo. No borrar `push_envios`, no inventar asociaciones ni usar `migration repair` sin comprobar el esquema y autorización.

Si falla el servidor nuevo con las migraciones ya aplicadas, mantener avisos pausados: volver al servidor anterior sin medidas adicionales reproduce la omisión comprobada. Preparar y verificar una corrección o una migración de compatibilidad/reversión revisada antes de reanudar. Un rollback del despliegue no revierte la base de datos.

## Validación física pendiente

En un entorno autorizado con HTTPS y datos sintéticos, verificar primero preferencia general activada, claves públicas VAPID coincidentes, variables de servidor, migraciones y fecha de Lima. Usar una sola cuenta autorizada, un dispositivo y una obligación impaga de prueba que vence hoy; asegurarse de que no fue ya notificada a ese dispositivo.

1. **iPhone:** iOS 16.4 o posterior; agregar la web a Inicio, abrir desde su icono y permitir avisos. **PC:** Chrome o Edge actualizado, HTTPS, permisos del sitio y notificaciones del sistema habilitadas.
2. Fuera de la ventana del cron, abrir Configuración › Notificaciones, comprobar el estado del dispositivo y activarlo. Bloquear o cerrar la aplicación y verificar que llega «Vence hoy» o el resumen; distinguirlo de «Avisos activados». Confirmar que no muestra empresa, código ni importe y que al tocarlo la navegación exige sesión cuando corresponda.
3. Repetir la comprobación de estado y una ejecución controlada del cron únicamente si está autorizada; verificar que la misma obligación no se repite. Confirmar una obligación pagada no genera aviso. La entrega puede tardar o fallar por conectividad, sistema o proveedor; la aceptación no demuestra visualización.
4. Si PC muestra «Error retrieving push subscription», registrar navegador/versión y paso exacto sin copiar endpoint, claves ni tokens. Comprobar HTTPS, permiso del sitio y sistema, registro y estado del service worker, conectividad y política del navegador; ensayar un perfil limpio y revisar consola y códigos cortos de servidor sin datos sensibles. No borrar datos de otros sitios ni rotar claves sin autorización.

## Riesgos y etapas pendientes

El cron es diario y su entrega no es garantizada; una obligación creada o editada después del cron aún no dispara un aviso. Las reservas inciertas no se reintentan automáticamente para evitar duplicados. Un pago puede ocurrir entre consulta y envío. Resúmenes históricos no tienen trazabilidad recuperable y el aviso puede omitirse conservadoramente. La prueba física y la configuración real siguen pendientes.

- **3.6.B:** disparadores para altas y ediciones que vencen hoy, con diseño y recuperación de fallos por definir.
- **3.6.C:** validación y cierre posterior que se acuerde, incluidas pruebas físicas, resolución del error de PC y revisión operativa; no se presupone implementación adicional.
