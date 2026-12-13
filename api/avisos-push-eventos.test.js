import test from 'node:test'
import assert from 'node:assert/strict'
import { crearManejadorEventos } from './avisos-push-eventos.js'

test('el endpoint exige el secreto exclusivo y procesa únicamente POST', async () => {
  let llamadas = 0
  const env = { PUSH_EVENT_SECRET: 'event-secret', CRON_SECRET: 'cron-secret', SUPABASE_URL: 'http://local', SUPABASE_SERVICE_ROLE_KEY: 'local', VAPID_PUBLIC_KEY: 'public', VAPID_PRIVATE_KEY: 'private', VAPID_SUBJECT: 'mailto:test@example.test' }
  const handler = crearManejadorEventos({ env, dependencias: { repo: () => ({ async reclamarEventos() { llamadas++; return [] } }), emisor: () => ({}) } })
  const pedir = async (method, authorization) => {
    const res = { setHeader() {}, end() {} }
    await handler({ method, headers: { authorization } }, res)
    return res.statusCode
  }
  assert.equal(await pedir('POST', 'Bearer cron-secret'), 401)
  assert.equal(await pedir('POST', ''), 401)
  assert.equal(await pedir('GET', 'Bearer event-secret'), 405)
  assert.equal(await pedir('POST', 'Bearer event-secret'), 200)
  assert.equal(llamadas, 1)
})
