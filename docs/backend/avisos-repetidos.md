# Aviso repetido cada 10 minutos (18:00–23:00, hora de Lima)

Pensado para la exposición: mientras una obligación **que vence hoy** siga sin pagarse, cada dispositivo confirmado recibe un aviso cada 10 minutos entre las 18:00 y las 22:59 (Lima). Al pagarse o cancelarse la obligación deja de avisar sola. Fuera de esa franja el comportamiento no cambia: un aviso diario desde las 09:00 (`api/avisos-push.js`, cron de Vercel).

## Qué se añadió (todo aditivo)

| Pieza | Función |
|---|---|
| `supabase/migrations/20261217000021_repeticion_push.sql` | Tabla `push_repeticiones` (una fila por dispositivo + obligación + bloque de 10 min, índice único = barrera contra doble envío), `reservar_repeticion_push`, `finalizar_repeticion_push` e `invocar_repeticion_push`. Solo `service_role`. No toca `push_envios` ni el aviso diario. |
| `supabase/migrations/20261217000022_programador_repeticion_push.sql` | Programa con `pg_cron` la tarea `push_repeticion_10min` (`*/10 23,0-3 * * *` UTC = 18:00–22:50 Lima). **Es lo que activa la repetición.** |
| `api/avisos-push-repeticion.js` | Endpoint POST, protegido con `PUSH_EVENT_SECRET` (el mismo del procesador de eventos; no acepta `CRON_SECRET`). |
| `api/_lib/push.js` → `repetirAvisos` | Calcula el bloque, reserva por dispositivo, envía con TTL de 9 min y cierra el lote. |
| `public/sw.js` | `renotify` para que el aviso nuevo reemplace al anterior pero vuelva a sonar. |

La base valida la ventana y el bloque con su propio reloj (`bloque_invalido`, `fuera_de_ventana`): aunque alguien llame al endpoint a otra hora, no se envía nada.

## Cómo se llama desde la base

`invocar_repeticion_push()` reutiliza los secretos de Vault que ya usa el disparador de eventos (`push_eventos_url` y `push_eventos_secret`): deriva la URL cambiando `avisos-push-eventos` por `avisos-push-repeticion`. **No se crea ningún secreto nuevo y no se necesita `CRON_SECRET` en Supabase.** Si falta Vault, `pg_net` o alguno de los secretos, no hace nada y no falla.

## Pasos de producción (en este orden; nada de esto se ha aplicado)

1. **Desplegar el código** (esta rama) en Vercel. Comprobar que `GET /api/avisos-push-repeticion` responde 405 y `POST` sin cabecera 401.
2. **Aplicar la migración 00021** (tabla y funciones). No cambia el comportamiento actual.
3. **Instalar `pg_cron`**: Dashboard de Supabase → Database → Extensions → `pg_cron` (o dejar que la 00022 lo intente con `create extension if not exists pg_cron`).
4. **Aplicar la migración 00022**, que programa la tarea. A partir de ahí, cada 10 minutos dentro de la ventana.
5. **Verificar** (consultas abajo) y, durante la exposición, mirar `push_repeticiones` y `net._http_response`.

Para **apagarlo** al terminar: `select cron.unschedule('push_repeticion_10min');`

## Consultas de seguimiento

```sql
-- ¿Se está ejecutando la tarea?
select jobname, schedule, active from cron.job where jobname = 'push_repeticion_10min';
select status, return_message, start_time from cron.job_run_details order by start_time desc limit 10;

-- ¿Qué respondió el endpoint? (200 = ok)
select status_code, created from net._http_response order by created desc limit 10;

-- ¿Qué se envió por bloque?
select bloque, estado, count(*) from public.push_repeticiones group by 1, 2 order by 1 desc limit 20;
```

## Comportamiento y límites

- Una reserva por dispositivo, obligación y bloque: si cron o red repiten la llamada dentro del mismo bloque, no hay duplicados.
- Con más de 3 obligaciones pendientes se envía **un solo resumen** por bloque y dispositivo (igual que el aviso diario).
- 404/410 del servicio push (`expirada`) elimina el dispositivo; el registro de repeticiones se conserva.
- Si el servicio push no responde, la reserva queda `incierto` y no se reintenta dentro del bloque; el siguiente bloque vuelve a intentarlo.
- Los pagos se comprueban en cada reserva (no solo al listar): una obligación pagada entre la lista y el envío no se avisa.
- No requiere Vercel Pro: el programador es la base de datos. El cron diario de Vercel se mantiene tal cual.
- Probado en PGlite (sección 12 de `supabase/tests/seguridad.pglite.mjs`, con reloj fijado a las 19:12 de Lima) y con pruebas unitarias (`api/_lib/push-repeticion.test.js`, `api/avisos-push-repeticion.test.js`). No se ha probado contra el `pg_cron` ni el `pg_net` reales de Supabase ni con un dispositivo físico.
