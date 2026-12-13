// Supabase temporal y proveedor simulado; nunca contacta servicios push externos.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { crearManejador } from '../../api/avisos-push.js'
import { clienteServicio, crearRepositorioPush, verificarSesion } from '../../api/_lib/repositorio.js'

const url = process.env.LOCAL_SUPABASE_URL, anon = process.env.LOCAL_SUPABASE_ANON_KEY, key = process.env.LOCAL_SUPABASE_SERVICE_KEY
if (url !== 'http://127.0.0.1:58421' || !anon || !key) throw new Error('Solo se admite la instancia aislada 127.0.0.1:58421')
const opts = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, key, opts), cliente = createClient(url, anon, opts)
const ok = ({ data, error }) => { if (error) throw error; return data }
const suffix = randomUUID().slice(0, 8), email = `activacion-${suffix}@example.test`, password = randomBytes(24).toString('base64url')
const user = ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { rol: 'asistente' } })).user
const token = ok(await cliente.auth.signInWithPassword({ email, password })).session.access_token
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const vapid = webpush.generateVAPIDKeys(), secret = randomBytes(24).toString('hex')
const env = { CRON_SECRET: secret, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, VAPID_PUBLIC_KEY: vapid.publicKey, VITE_VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: 'mailto:push@example.test' }
const envios = []
const handler = crearManejador({ env, ahora: () => new Date(`${hoy}T23:00:00-05:00`), dependencias: { repo: () => crearRepositorioPush(clienteServicio(env)), emisor: () => ({ async enviar(s,c) { envios.push({ endpoint: s.endpoint, carga: c }) } }), verificar: t => verificarSesion(t, env) } })
async function pedir(method, bearer, body) {
  const res = { setHeader() {}, end(s) { this.cuerpo = JSON.parse(s) } }
  await handler({ method, headers: { authorization: `Bearer ${bearer}` }, body }, res)
  return res
}
const sus = { endpoint: `https://fcm.googleapis.com/fcm/send/aislada-${suffix}`, keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') } }
const crear = async () => { const id = `r_${randomUUID().replaceAll('-', '')}`; ok(await cliente.from('recibos').insert({ id, tipo: 'Servicio', empresa: 'Prueba', codigo: `P-${randomBytes(4).toString('hex')}`, fecha_limite: hoy, monto: 10 })); return id }
ok(await admin.from('preferencias').update({ notificaciones: true }).eq('id', true))
const primero = await crear(), pagada = await crear()
ok(await admin.from('recibos').update({ estado: 'Pagado' }).eq('id', pagada))
const activo = await pedir('POST', token, { accion: 'suscribir', suscripcion: sus })
assert.equal(activo.statusCode, 200)
const propios = () => envios.filter(e => e.endpoint === sus.endpoint)
assert.equal(propios().length, 1)
assert.ok(['vence_hoy', 'vence_hoy_resumen'].includes(propios()[0].carga.tipo))
const registro = ok(await admin.from('push_envios').select('recibo_id,estado').eq('usuario_id', user.id))
assert.ok(registro.some(r => r.recibo_id === primero && r.estado === 'enviado'))
assert.ok(!registro.some(r => r.recibo_id === pagada))
const nuevo = await crear()
const handlerCron = crearManejador({ env, ahora: () => new Date(`${hoy}T09:10:00-05:00`), dependencias: { repo: () => crearRepositorioPush(clienteServicio(env)), emisor: () => ({ async enviar(s,c) { envios.push({ endpoint: s.endpoint, carga: c }) } }), verificar: t => verificarSesion(t, env) } })
const res = { setHeader() {}, end(s) { this.cuerpo = JSON.parse(s) } }
await handlerCron({ method: 'GET', headers: { authorization: `Bearer ${secret}` } }, res)
assert.equal(res.statusCode, 200)
assert.equal(propios().length, 2)
assert.equal(propios()[1].carga.url, `/recibos/${nuevo}`)
assert.ok(propios().every(e => !/Prueba|10\.00|S\//.test(JSON.stringify(e.carga))))
const concurrente = await crear()
const before = propios().length
const cronConcurrente = { setHeader() {}, end(s) { this.cuerpo = JSON.parse(s) } }
await Promise.all([
  pedir('POST', token, { accion: 'suscribir', suscripcion: sus }),
  handlerCron({ method: 'GET', headers: { authorization: `Bearer ${secret}` } }, cronConcurrente),
])
assert.equal(cronConcurrente.statusCode, 200)
assert.equal(propios().length - before, 1)
assert.equal(propios().at(-1).carga.url, `/recibos/${concurrente}`)
console.log('Integración aislada: activación nocturna, pagada excluida y cron envía solo la nueva obligación')
