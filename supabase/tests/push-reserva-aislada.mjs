// Solo la instancia temporal de esta subetapa; no contacta proveedores push.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'

const exec = promisify(execFile)
const db = 'supabase_db_pagos_push_validation_36'
const sql = async (query) => (await exec('docker', ['exec', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-qAt', '-v', 'ON_ERROR_STOP=1', '-c', query])).stdout.trim()
const user = randomUUID(), recibo = `r_${randomUUID().replaceAll('-', '')}`
const ep = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`
const p = 'B' + 'A'.repeat(86), a = 'C'.repeat(22)
const setup = await sql(`insert into auth.users(id,raw_app_meta_data) values ('${user}', '{"rol":"asistente"}');
select set_config('request.jwt.claim.sub','${user}',false);
update public.preferencias set notificaciones=true where id=true;
insert into public.recibos(id,tipo,empresa,codigo,fecha_limite,monto) values ('${recibo}','Servicio','Prueba','${recibo.slice(0, 14)}',(now() at time zone 'America/Lima')::date,10);
select public.registrar_suscripcion_push('${user}','${ep}','${p}','${a}');`)
const sus = setup.split('\n').at(-1)
assert.equal(await sql(`select recibo_id from public.vencimientos_activacion('${sus}','${user}',(now() at time zone 'America/Lima')::date) where recibo_id='${recibo}'`), recibo)
assert.equal(await sql(`select count(*) from public.avisos_push_del_dia((now() at time zone 'America/Lima')::date) where suscripcion_id='${sus}'`), '0')
const query = `select coalesce(array_length(reservados,1),0) from public.reservar_vencimientos_activacion('${sus}','${user}',(now() at time zone 'America/Lima')::date,array['${recibo}']);`
const results = await Promise.all(Array.from({ length: 8 }, () => sql(query)))
assert.deepEqual(results.map(Number).sort(), [0,0,0,0,0,0,0,1])
assert.equal(await sql(`select count(*) from public.push_envios where suscripcion_id='${sus}' and recibo_id='${recibo}'`), '1')
assert.equal(await sql(`select count(*) from public.push_suscripciones where id='${sus}' and confirmada_en is null`), '1')
const sus2 = await sql(`select public.registrar_suscripcion_push('${user}','${ep}-2','${p}','${a}')`)
await sql(`select public.confirmar_suscripcion_push('${sus2}','${user}')`)
const activar = `select coalesce(array_length(reservados,1),0) from public.reservar_vencimientos_activacion('${sus2}','${user}',(now() at time zone 'America/Lima')::date,array['${recibo}'])`
const cron = `select case when reservado then 1 else 0 end from public.reservar_aviso_push('${sus2}','${user}',(now() at time zone 'America/Lima')::date,'vence_hoy','${recibo}')`
assert.deepEqual((await Promise.all([sql(activar),sql(cron)])).map(Number).sort(), [0,1])
console.log('Concurrencia real: una reserva, sin confirmar la suscripción')
