-- Programador del aviso repetido: pg_cron llama a invocar_repeticion_push() cada 10 minutos.
-- APLICAR SOLO DESPUÉS de desplegar /api/avisos-push-repeticion (si no existe, la llamada recibe 404 y no pasa nada,
-- pero no habría avisos). Es la única migración que activa la repetición; quitarla es `select cron.unschedule(...)`.
--  · Horario en UTC: '*/10 23,0-3 * * *' = 18:00-22:50 en Lima (UTC-5 todo el año), la misma ventana que valida el
--    servidor y reservar_repeticion_push. Fuera de ella no se hace ninguna llamada.
--  · Si pg_cron no está disponible (p. ej. pruebas locales), no hace nada y no falla.
--  · Es segura de repetir: reemplaza la tarea si ya existe.
do $$
begin
  if not exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    raise notice 'pg_cron no está disponible: no se programa la repetición';
    return;
  end if;
  create extension if not exists pg_cron;
  begin
    perform cron.unschedule('push_repeticion_10min');
  exception when others then null;   -- no existía
  end;
  perform cron.schedule('push_repeticion_10min', '*/10 23,0-3 * * *', 'select public.invocar_repeticion_push()');
exception when others then
  raise warning 'programador_repeticion_push: %', sqlstate;
end $$;
