import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { crearRepositorioPush } from '../../api/_lib/repositorio.js'
import { procesarEventos } from '../../api/_lib/eventosPush.js'
import { enviarAvisosDelDia } from '../../api/_lib/push.js'

const url = process.env.LOCAL_SUPABASE_URL
if (url !== 'http://127.0.0.1:58321') throw new Error('Se requiere la instancia local aislada')
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const db = createClient(url, process.env.LOCAL_SUPABASE_SERVICE_KEY, opts)
const user = createClient(url, process.env.LOCAL_SUPABASE_ANON_KEY, opts)
const ok = ({ data, error }) => { if (error) throw error; return data }
const suffix = randomUUID().slice(0, 8), password = randomBytes(20).toString('base64url')
const email = `evento-${suffix}@example.test`
const cuenta = ok(await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { rol: 'asistente' } })).user
ok(await user.auth.signInWithPassword({ email, password }))
const repo = crearRepositorioPush(db)
const p256dh = Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url')
const auth = randomBytes(16).toString('base64url')
const dispositivo = { endpoint: `https://fcm.googleapis.com/fcm/send/event-${suffix}`, p256dh, auth }
const id = await repo.registrar(cuenta.id, dispositivo)
await repo.confirmar(id, cuenta.id)
ok(await db.from('preferencias').update({ notificaciones: true }).eq('id', true))
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const recibo = ok(await user.from('recibos').insert({ tipo: 'Servicio', empresa: 'Prueba local', codigo: suffix, fecha_limite: hoy, monto: 10 }).select().single())
let envios = 0
const emisor = { async enviar() { envios++ } }
const ahora = new Date(`${hoy}T14:30:00Z`)
await Promise.all([
  procesarEventos({ repo, emisor, ahora, pausa: 0 }),
  enviarAvisosDelDia({ repo, emisor, ahora, pausa: 0 }),
])
assert.equal(envios, 1, 'evento y cron no duplican el envío')
await procesarEventos({ repo, emisor, ahora, pausa: 0 })
assert.equal(envios, 1, 'recuperación no duplica el envío')
const filas = ok(await db.from('push_envios').select('estado,recibo_id').eq('suscripcion_id', id).eq('recibo_id', recibo.id))
assert.deepEqual(filas.map(f => f.estado), ['enviado'])
ok(await db.from('preferencias').update({ notificaciones: false }).eq('id', true))
const sinAviso = ok(await user.from('recibos').insert({ tipo: 'Servicio', empresa: 'Prueba local', codigo: `off-${suffix}`, fecha_limite: hoy, monto: 10 }).select().single())
await procesarEventos({ repo, emisor, ahora, pausa: 0 })
assert.equal(envios, 1, 'preferencia global desactivada')
assert.equal(ok(await db.from('push_envios').select('id').eq('recibo_id', sinAviso.id)).length, 0)
ok(await db.from('preferencias').update({ notificaciones: true }).eq('id', true))
const incierto = ok(await user.from('recibos').insert({ tipo: 'Servicio', empresa: 'Prueba local', codigo: `inc-${suffix}`, fecha_limite: hoy, monto: 10 }).select().single())
let inciertos = 0
const sinRespuesta = { async enviar() { inciertos++; throw { code: 'ETIMEDOUT' } } }
await procesarEventos({ repo, emisor: sinRespuesta, ahora, pausa: 0 })
await procesarEventos({ repo, emisor: sinRespuesta, ahora, pausa: 0 })
assert.equal(inciertos, 1, 'resultado incierto no se reenvía')
assert.equal(ok(await db.from('push_envios').select('estado').eq('recibo_id', incierto.id)).at(0).estado, 'incierto')
console.log('OK: concurrencia, preferencia e incierto con Supabase local y proveedor simulado')
