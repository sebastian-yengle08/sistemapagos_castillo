// Usa únicamente Supabase temporal 59421 y un emisor simulado.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { crearManejador as nuevo } from '../../api/avisos-push.js'
import { clienteServicio, crearRepositorioPush, verificarSesion } from '../../api/_lib/repositorio.js'

const snapshot = new URL('../../node_modules/.push-transition/old-api/', import.meta.url)
mkdirSync(new URL('_lib/', snapshot), { recursive: true })
for (const file of ['avisos-push.js', '_lib/http.js', '_lib/push.js', '_lib/repositorio.js', '_lib/emisorPush.js']) {
  writeFileSync(new URL(file, snapshot), execFileSync('git', ['show', `origin/main:api/${file}`]))
}
const { crearManejador: anterior } = await import(new URL('avisos-push.js', snapshot))

const url = process.env.LOCAL_SUPABASE_URL, anon = process.env.LOCAL_SUPABASE_ANON_KEY, key = process.env.LOCAL_SUPABASE_SERVICE_KEY
if (url !== 'http://127.0.0.1:59421' || !anon || !key) throw new Error('Se requiere el Supabase aislado de transición')
const opciones = { auth: { persistSession: false, autoRefreshToken: false } }, admin = createClient(url, key, opciones), cliente = createClient(url, anon, opciones)
const ok = r => { if (r.error) throw r.error; return r.data }
const suffix = randomUUID().slice(0,8), correo = `transicion-${suffix}@example.test`, clave = randomBytes(24).toString('base64url')
ok(await admin.auth.admin.createUser({ email: correo, password: clave, email_confirm: true, app_metadata: { rol: 'asistente' } }))
const token = ok(await cliente.auth.signInWithPassword({ email: correo, password: clave })).session.access_token
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const vapid = webpush.generateVAPIDKeys(), secret = randomBytes(24).toString('hex')
const env = { CRON_SECRET: secret, VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: key, VAPID_PUBLIC_KEY: vapid.publicKey, VITE_VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: 'mailto:push@example.test' }
const envios = [], deps = { repo: () => crearRepositorioPush(clienteServicio(env)), emisor: () => ({ async enviar(s,c) { envios.push({ endpoint: s.endpoint, carga: c }) } }), verificar: t => verificarSesion(t, env) }
const handler = (crear) => crear({ env, ahora: () => new Date(`${hoy}T09:10:00-05:00`), dependencias: deps })
const old = handler(anterior), updated = handler(nuevo)
async function pedir(h, method, bearer, body) { const res = { setHeader() {}, end(s) { this.cuerpo = JSON.parse(s) } }; await h({ method, headers: { authorization: `Bearer ${bearer}` }, body }, res); return res }
const sus = { endpoint: `https://fcm.googleapis.com/fcm/send/transicion-${suffix}`, keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') } }
const crear = async () => { const id = `r_${randomUUID().replaceAll('-', '')}`; ok(await cliente.from('recibos').insert({ id, tipo: 'Servicio', empresa: 'Prueba', codigo: `P-${randomBytes(4).toString('hex')}`, fecha_limite: hoy, monto: 10 })); return id }
ok(await admin.from('preferencias').update({ notificaciones: true }).eq('id', true))
assert.equal((await pedir(old, 'POST', token, { accion: 'suscribir', suscripcion: sus })).statusCode, 200)
const primero = await crear()
await pedir(old, 'GET', secret)
assert.equal(envios.filter(e => e.endpoint === sus.endpoint && e.carga.url === `/recibos/${primero}`).length, 1)
for (let i=0; i<3; i++) await crear()
const antes = envios.length
await pedir(old, 'GET', secret)
assert.equal(envios.length, antes, 'el servidor anterior omite el resumen por solapamiento')
await pedir(updated, 'GET', secret)
assert.equal(envios.length, antes + 1, 'el servidor nuevo envía el resumen de las obligaciones restantes')
assert.equal(envios.at(-1).carga.tipo, 'vence_hoy_resumen')
assert.match(envios.at(-1).carga.texto, /^3 obligaciones/)
console.log('Transición: servidor antiguo omite el resumen; servidor nuevo envía las tres obligaciones restantes')
