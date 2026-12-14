import assert from 'node:assert/strict'
import http from 'node:http'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { crearRepositorioPush } from '../../api/_lib/repositorio.js'
import { crearManejadorEventos } from '../../api/avisos-push-eventos.js'
import { crearManejador } from '../../api/avisos-push.js'

if (process.env.LOCAL_SUPABASE_URL !== 'http://127.0.0.1:58321') throw Error('Solo Supabase aislado')
const url = process.env.LOCAL_SUPABASE_URL
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const db = createClient(url, process.env.LOCAL_SUPABASE_SERVICE_KEY, options)
const client = createClient(url, process.env.LOCAL_SUPABASE_ANON_KEY, options)
const ok = ({ data, error }) => { if (error) throw error; return data }
const sql = (input) => {
  const r = spawnSync('docker', ['exec', '-i', 'supabase_db_castillo_push_events_test', 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-d', 'postgres'], { input, encoding: 'utf8', windowsHide: true })
  if (r.status !== 0) throw Error(`psql local: ${r.stderr}`)
}
const secret = randomBytes(32).toString('hex')
const vapid = { VAPID_PUBLIC_KEY: 'publica-local', VAPID_PRIVATE_KEY: 'privada-local', VAPID_SUBJECT: 'mailto:test@example.test' }
const env = { ...vapid, PUSH_EVENT_SECRET: secret, CRON_SECRET: 'cron-local', SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: process.env.LOCAL_SUPABASE_SERVICE_KEY, VITE_SUPABASE_ANON_KEY: process.env.LOCAL_SUPABASE_ANON_KEY }
const repo = crearRepositorioPush(db)
const suffix = randomUUID().slice(0, 8), password = randomBytes(24).toString('base64url'), email = `http-${suffix}@example.test`
const account = ok(await db.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { rol: 'asistente' } })).user
const token = ok(await client.auth.signInWithPassword({ email, password })).session.access_token
const sub = { endpoint: `https://fcm.googleapis.com/fcm/send/http-${suffix}`, keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') } }
const subId = await repo.registrar(account.id, { endpoint: sub.endpoint, ...sub.keys })
await repo.confirmar(subId, account.id)
ok(await db.from('preferencias').update({ notificaciones: true }).eq('id', true))
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const sent = [], requests = []
const emisor = { async enviar(_, carga) { sent.push(carga) } }
const eventHandler = crearManejadorEventos({ env, dependencias: { repo: () => repo, emisor: () => emisor } })
let fail = false
const server = http.createServer(async (req, res) => {
  requests.push({ authorization: req.headers.authorization, at: Date.now() })
  if (fail) { res.writeHead(503); res.end(); return }
  await eventHandler(req, res)
})
await new Promise(resolve => server.listen(58400, '0.0.0.0', resolve))
const wait = async (fn, label) => {
  const until = Date.now() + 20000
  while (Date.now() < until) { if (await fn()) return; await new Promise(r => setTimeout(r, 150)) }
  throw Error(`Tiempo agotado: ${label}`)
}
const insert = async (tag) => ok(await client.from('recibos').insert({ tipo: 'Servicio', empresa: 'Prueba HTTP local', codigo: `${tag}-${suffix}`, fecha_limite: hoy, monto: 10 }).select().single())
const event = async (id) => ok(await db.from('push_eventos').select('estado').eq('recibo_id', id).single())
const recover = async () => fetch('http://127.0.0.1:58400/', { method: 'POST', headers: { Authorization: `Bearer ${secret}` } })
try {
  sql(`create extension if not exists pg_net with schema extensions; select vault.create_secret('http://host.docker.internal:58400/', 'push_eventos_url'); select vault.create_secret('${secret}', 'push_eventos_secret');`)
  const first = await insert('real')
  await wait(async () => (await event(first.id)).estado === 'completado', 'pg_net -> endpoint')
  assert.equal(requests.length, 1)
  assert.equal(requests[0].authorization, `Bearer ${secret}`)
  assert.equal(sent.length, 1)
  console.log('OK: commit -> pg_net -> endpoint autenticado -> push simulado')

  fail = true
  const second = await insert('fallo')
  await wait(() => requests.length >= 2, 'HTTP 503 real')
  assert.equal((await event(second.id)).estado, 'pendiente')
  assert.equal(sent.length, 1)
  fail = false
  assert.equal((await recover()).status, 200)
  assert.equal((await event(second.id)).estado, 'completado')
  assert.equal(sent.length, 2)
  assert.equal((await recover()).status, 200)
  assert.equal(sent.length, 2)
  console.log('OK: HTTP 503 real, evento persistido y recuperación sin duplicados')

  sql('drop extension pg_net;')
  const third = await insert('sinnet')
  assert.equal((await event(third.id)).estado, 'pendiente')
  assert.equal((await recover()).status, 200)
  assert.equal(sent.length, 3)
  console.log('OK: fallo de pg_net no impide guardar ni recuperar')

  for (const r of [first, second, third]) ok(await db.from('recibos').update({ fecha_limite: '2099-12-31' }).eq('id', r.id))
  // Se crean las tres reservas en paralelo: la activación usa la función real del endpoint.
  const fourth = await insert('carrera')
  let waiting = 0, release, consultasListas
  const gate = new Promise(resolve => { release = resolve })
  const listas = new Promise(resolve => { consultasListas = resolve })
  const barrier = async () => { waiting++; if (waiting === 2) consultasListas(); if (waiting === 3) release(); await gate }
  const raceRepo = { ...repo,
    async reservarCron(...args) { await barrier(); return repo.reservarCron(...args) },
    async reservarLote(...args) { await barrier(); return repo.reservarLote(...args) },
    // Las consultas del cron y evento preceden al registro real de activación.
    async registrar(...args) { await listas; return repo.registrar(...args) },
  }
  const { enviarAvisosDelDia } = await import('../../api/_lib/push.js')
  const { procesarEventos } = await import('../../api/_lib/eventosPush.js')
  const activation = crearManejador({ env, dependencias: { repo: () => raceRepo, emisor: () => emisor, verificar: async t => t === token ? { ok: true, usuarioId: account.id, rol: 'asistente' } : { ok: false } } })
  const res = { statusCode: 0, setHeader() {}, end() {} }
  const fakeNow = new Date(`${hoy}T14:10:00Z`)
  await Promise.race([
    Promise.all([
      procesarEventos({ repo: raceRepo, emisor, ahora: fakeNow, pausa: 0 }),
      enviarAvisosDelDia({ repo: raceRepo, emisor, ahora: fakeNow, pausa: 0 }),
      activation({ method: 'POST', headers: { authorization: `Bearer ${token}` }, body: { accion: 'suscribir', suscripcion: sub } }, res),
    ]),
    new Promise((_, reject) => setTimeout(() => reject(Error('Barrera de tres rutas no alcanzada')), 20000)),
  ])
  const reservations = ok(await db.from('push_envios').select('estado').eq('recibo_id', fourth.id).eq('suscripcion_id', subId))
  assert.equal(reservations.length, 1)
  assert.equal(reservations[0].estado, 'enviado')
  assert.equal(sent.length, 4)
  console.log('OK: evento, cron y reserva de activación simultáneos; una reserva y un envío')
} finally { await new Promise(resolve => server.close(resolve)) }
