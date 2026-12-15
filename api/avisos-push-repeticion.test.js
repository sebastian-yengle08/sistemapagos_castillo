import test from 'node:test'
import assert from 'node:assert/strict'
import { crearManejadorRepeticion } from './avisos-push-repeticion.js'

const env = { PUSH_EVENT_SECRET: 'secreto-eventos', CRON_SECRET: 'secreto-cron', SUPABASE_URL: 'http://local', SUPABASE_SERVICE_ROLE_KEY: 'local', VAPID_PUBLIC_KEY: 'public', VAPID_PRIVATE_KEY: 'private', VAPID_SUBJECT: 'mailto:prueba@example.test' }

function pedir(handler, method, authorization) {
  const res = { setHeader() {}, end(c) { this.cuerpo = c } }
  return handler({ method, headers: { authorization } }, res).then(() => res)
}

test('exige POST y el secreto exclusivo (no acepta CRON_SECRET)', async () => {
  let llamadas = 0
  const dependencias = { repo: () => ({ notificacionesActivas: async () => { llamadas++; return false } }), emisor: () => ({}) }
  const ahora = () => new Date('2026-12-16T00:05:00Z')
  const h = crearManejadorRepeticion({ env, ahora, dependencias })
  assert.equal((await pedir(h, 'GET', 'Bearer secreto-eventos')).statusCode, 405)
  assert.equal((await pedir(h, 'POST', undefined)).statusCode, 401)
  assert.equal((await pedir(h, 'POST', 'Bearer secreto-cron')).statusCode, 401)
  assert.equal((await pedir(h, 'POST', 'Bearer incorrecto')).statusCode, 401)
  assert.equal(llamadas, 0)
  const ok = await pedir(h, 'POST', 'Bearer secreto-eventos')
  assert.equal(ok.statusCode, 200)
  assert.equal(llamadas, 1)
  assert.equal(JSON.parse(ok.cuerpo).codigo, 'avisos_desactivados')
})

test('sin PUSH_EVENT_SECRET o sin VAPID responde 503 y no consulta nada', async () => {
  const dependencias = { repo: () => assert.fail('no debía consultar'), emisor: () => ({}) }
  const sinSecreto = crearManejadorRepeticion({ env: { ...env, PUSH_EVENT_SECRET: '' }, dependencias })
  assert.equal((await pedir(sinSecreto, 'POST', 'Bearer x')).statusCode, 503)
  const sinVapid = crearManejadorRepeticion({ env: { ...env, VAPID_PRIVATE_KEY: '' }, dependencias })
  assert.equal((await pedir(sinVapid, 'POST', 'Bearer secreto-eventos')).statusCode, 503)
})

test('fuera de la ventana responde omitido', async () => {
  const h = crearManejadorRepeticion({ env, ahora: () => new Date('2026-12-15T19:00:00Z'), dependencias: { repo: () => ({ notificacionesActivas: async () => assert.fail('no debía consultar') }), emisor: () => ({}) } })
  const r = await pedir(h, 'POST', 'Bearer secreto-eventos')
  assert.equal(r.statusCode, 200)
  assert.equal(JSON.parse(r.cuerpo).codigo, 'fuera_de_ventana')
})
