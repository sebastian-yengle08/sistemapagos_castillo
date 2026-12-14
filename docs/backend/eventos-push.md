# Eventos push de vencimiento

La migración 00018 registra eventos en la misma transacción de la obligación. El trigger intenta despertar el endpoint con pg_net y captura errores de invocación; si no hay Vault, pg_net o configuración, la obligación y el evento se conservan. El procesador reclama hasta 10 eventos, con reserva de dos minutos, y reutiliza las reservas por dispositivo de 00016/00017. El cron diario también reclama pendientes. Los eventos de días anteriores se marcan vencidos.

## Configuración posterior a la aprobación de despliegue

1. Confirmar respaldo, migraciones y versión de PostgreSQL. Mantener ausentes `push_eventos_url` y `push_eventos_secret` de Vault: así 00018 persiste eventos sin invocar HTTP. El servidor anterior sigue usando sus funciones existentes.
2. Instalar `pg_net` en Supabase (está disponible pero no instalado) y aplicar 00018. No instalar ni aplicar en producción sin autorización. Mantener el disparador HTTP deshabilitado dejando ausente al menos uno de los secretos de Vault.
3. Configurar en Vercel `PUSH_EVENT_SECRET` con un secreto exclusivo y aleatorio, distinto de `CRON_SECRET`, y desplegar el servidor nuevo. La migración debe estar aplicada antes: el cron nuevo consulta las funciones de 00018.
4. Verificar que el endpoint nuevo responde autenticado. Solo entonces crear en Vault `push_eventos_url` con la URL HTTPS exacta de `/api/avisos-push-eventos` y `push_eventos_secret` con el mismo secreto; la invocación HTTP comienza cuando ambos existen. Limitar el acceso a Vault y a pg_net: las solicitudes en cola contienen la cabecera de autorización.
5. Recuperar los eventos del día acumulados durante el despliegue mediante el endpoint autenticado y comprobar los resultados sin imprimir secretos. Requiere autorización de despliegue y validación en producción.

## Recuperación

El cron recupera eventos pendientes del día de Lima. Para recuperación operativa en el mismo día puede invocarse el endpoint mediante POST autenticado con el secreto de eventos, sin pasar destinatarios. Consultar estados y errores sin exponer endpoints ni secretos. Una reserva de evento vencida puede recuperarse; las reservas de envío inciertas no se reenvían automáticamente. Los fallos posteriores al cron pueden quedar pendientes hasta el día siguiente, cuando ya no corresponde enviar el aviso. El sistema no garantiza entrega física ni reintento inmediato.
