import test, { describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { crearManejador } from './avisos-push.js'

const SECRETO = 'secreto-de-cron-de-prueba-1234567890'
const ENV = {
  CRON_SECRET: SECRETO, VITE_SUPABASE_URL: 'http://supabase.local', VITE_SUPABASE_ANON_KEY: 'anon-prueba',
  SUPABASE_SERVICE_ROLE_KEY: 'servicio-prueba', VAPID_PUBLIC_KEY: 'BPublica', VITE_VAPID_PUBLIC_KEY: 'BPublica',
  VAPID_PRIVATE_KEY: 'privada-prueba', VAPID_SUBJECT: 'avisos@example.test',
}
const USUARIOS = {
  'token-gerente': { ok: true, usuarioId: 'g1', rol: 'gerente' },
  'token-asistente': { ok: true, usuarioId: 'a1', rol: 'asistente' },
  'token-sin-rol': { ok: false, codigo: 'sin_acceso' },
}
const P256 = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url')
const AUTH = Buffer.alloc(16, 9).toString('base64url')
const EP = 'https://fcm.googleapis.com/fcm/send/dispositivo-1'
const SUS = { endpoint: EP, expirationTime: null, keys: { p256dh: P256, auth: AUTH } }

function preparar({ env = ENV, ahora = '2026-12-10T14:10:00Z', emisor, registrar, filas = [], reserva } = {}) {
  const llamadas = { registros: [], confirmadas: [], retiradas: [], quitadas: [], envios: [], finales: [], vapid: null, avisosDelDia: 0 }
  const repo = {
    async registrar(u, s) { llamadas.registros.push([u, s.endpoint]); if (registrar) return registrar(u, s); return 'sus-1' },
    async confirmar(id, u) { llamadas.confirmadas.push([id, u]) },
    async retirar(id) { llamadas.retiradas.push(id) },
    async estado(u, e) { return u === 'a1' && e === EP ? 'confirmada' : 'inexistente' },
    async quitar(u, e) { llamadas.quitadas.push([u, e]); return u === 'a1' },
    async notificacionesActivas() { return true },
    async avisosDelDia() { llamadas.avisosDelDia++; return filas },
    async vencimientosActivacion(id, u) { return filas.filter(f => f.suscripcion_id === id && f.usuario_id === u).map(f => f.recibo_id) },
    async reservarLote(id, u, fecha, recibos) { return reserva ?? { grupo: 'l1', reservados: recibos } },
    async finalizarLote(id, u, estado) { llamadas.finales.push(estado); if (estado === 'enviado') llamadas.confirmadas.push(['sus-1', u]) },
    async reservar() { return { id: 'e1', reservado: true } },
    async finalizar() {},
  }
  const em = emisor ?? { async enviar(s, carga) { llamadas.envios.push([s.endpoint, carga.tipo]) } }
  const handler = crearManejador({
    env, ahora: () => new Date(ahora),
    dependencias: { repo: () => repo, emisor: (v) => { llamadas.vapid = v; return em }, verificar: async (t) => USUARIOS[t] ?? { ok: false, codigo: 'sin_sesion' } },
  })
  return { handler, llamadas }
}
async function pedir(handler, { method = 'GET', authorization, body } = {}) {
  const res = { statusCode: 0, headers: {}, cuerpo: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v }, end(t) { this.cuerpo = t } }
  await handler({ method, headers: authorization ? { authorization } : {}, body }, res)
  return { status: res.statusCode, json: JSON.parse(res.cuerpo || '{}'), headers: res.headers }
}
const post = (handler, token, body) => pedir(handler, { method: 'POST', authorization: token && `Bearer ${token}`, body })

let logs
const original = console.error
beforeEach(() => { logs = []; console.error = (...a) => logs.push(a.join(' ')) })
afterEach(() => { console.error = original })

describe('ejecución programada (cron)', () => {
  test('sin cabecera, con secreto incorrecto o sin "Bearer": 401 y no consulta nada', async () => {
    const { handler, llamadas } = preparar()
    for (const authorization of [undefined, 'Bearer otro', SECRETO, `Basic ${SECRETO}`]) {
      assert.equal((await pedir(handler, { authorization })).status, 401)
    }
    assert.equal(llamadas.avisosDelDia, 0)
  })
  test('sin CRON_SECRET configurado rechaza toda llamada', async () => {
    const { handler, llamadas } = preparar({ env: { ...ENV, CRON_SECRET: '' } })
    assert.equal((await pedir(handler, { authorization: 'Bearer ' })).status, 503)
    assert.equal(llamadas.avisosDelDia, 0)
  })
  test('sin claves VAPID o con claves públicas distintas: 503 sin enviar', async () => {
    for (const env of [{ ...ENV, VAPID_PRIVATE_KEY: '' }, { ...ENV, VITE_VAPID_PUBLIC_KEY: 'BOtra' }, { ...ENV, SUPABASE_SERVICE_ROLE_KEY: '' }]) {
      const { handler, llamadas } = preparar({ env })
      const r = await pedir(handler, { authorization: `Bearer ${SECRETO}` })
      assert.deepEqual([r.status, r.json.codigo], [503, 'configuracion_incompleta'])
      assert.equal(llamadas.avisosDelDia, 0)
    }
    assert.ok(logs.every((l) => !l.includes('privada-prueba') && !l.includes(SECRETO)))
  })
  test('con el secreto correcto consulta los vencimientos de hoy y responde un resumen', async () => {
    const { handler, llamadas } = preparar()
    const r = await pedir(handler, { authorization: `Bearer ${SECRETO}` })
    assert.equal(r.status, 200)
    assert.deepEqual([r.json.estado, r.json.fecha, r.json.avisos], ['completado', '2026-12-10', 0])
    assert.equal(llamadas.avisosDelDia, 1)
    assert.deepEqual(llamadas.vapid, { subject: 'mailto:avisos@example.test', publicKey: 'BPublica', privateKey: 'privada-prueba' })
    assert.equal(r.headers['cache-control'], 'no-store')
  })
  test('antes de las 09:00 de Lima no envía', async () => {
    const { handler, llamadas } = preparar({ ahora: '2026-12-10T10:00:00Z' })
    const r = await pedir(handler, { authorization: `Bearer ${SECRETO}` })
    assert.deepEqual([r.status, r.json.estado, r.json.codigo], [200, 'omitido', 'antes_de_hora'])
    assert.equal(llamadas.avisosDelDia, 0)
  })
})

describe('suscripción del dispositivo', () => {
  test('con deuda de hoy envía vencimiento solo al dispositivo activado, incluso de noche', async () => {
    const filas = ['sus-1', 'otro'].map(s => ({ suscripcion_id: s, usuario_id: 'a1', endpoint: s === 'sus-1' ? EP : 'https://fcm.googleapis.com/otro', p256dh: P256, auth: AUTH, recibo_id: 'r1' }))
    const { handler, llamadas } = preparar({ filas, ahora: '2026-12-11T03:00:00Z' })
    const r = await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion: SUS })
    assert.equal(r.status, 200)
    assert.deepEqual(llamadas.envios, [[EP, 'vence_hoy']])
  })
  test('con vencimiento rechazado o incierto no confirma la suscripción', async () => {
    const filas = [{ suscripcion_id: 'sus-1', usuario_id: 'a1', recibo_id: 'r1' }]
    for (const [fallo, estado] of [[{ statusCode: 403 }, 'fallido'], [new Error('timeout'), 'incierto'], [{ statusCode: 410 }, 'expirada']]) {
      const { handler, llamadas } = preparar({ filas, emisor: { async enviar() { throw fallo } } })
      assert.equal((await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion: SUS })).status, 502)
      assert.deepEqual(llamadas.finales, [estado])
      assert.deepEqual(llamadas.confirmadas, [])
    }
  })
  test('una reserva concurrente o resumen histórico no produce un segundo envío ni confirma', async () => {
    const filas = [{ suscripcion_id: 'sus-1', usuario_id: 'a1', recibo_id: 'r1' }]
    const { handler, llamadas } = preparar({ filas, reserva: { grupo: null, reservados: [], motivo: 'ya_registrado' } })
    assert.equal((await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion: SUS })).status, 409)
    assert.deepEqual(llamadas.envios, [])
    assert.deepEqual(llamadas.confirmadas, [])
  })
  test('sin sesión o sin rol válido no se administra nada', async () => {
    const { handler, llamadas } = preparar()
    assert.equal((await post(handler, null, { accion: 'suscribir', suscripcion: SUS })).status, 401)
    assert.equal((await post(handler, 'token-falso', { accion: 'suscribir', suscripcion: SUS })).status, 401)
    assert.equal((await post(handler, 'token-sin-rol', { accion: 'suscribir', suscripcion: SUS })).status, 403)
    assert.equal(llamadas.registros.length, 0)
  })
  test('gerente y asistente: registra con el usuario de la sesión, envía la prueba y solo entonces confirma', async () => {
    for (const [token, usuario] of [['token-asistente', 'a1'], ['token-gerente', 'g1']]) {
      const { handler, llamadas } = preparar()
      const r = await post(handler, token, { accion: 'suscribir', suscripcion: SUS, usuarioId: 'otro-usuario' })
      assert.deepEqual([r.status, r.json.estado], [200, 'confirmada'])
      assert.deepEqual(llamadas.registros, [[usuario, EP]], 'el usuario sale de la sesión, nunca del cuerpo')
      assert.deepEqual(llamadas.envios, [[EP, 'prueba']])
      assert.deepEqual(llamadas.confirmadas, [['sus-1', usuario]])
    }
  })
  test('si el aviso de prueba no llega, la suscripción NO se confirma y se retira', async () => {
    for (const [fallo, codigo] of [[{ statusCode: 410 }, 'prueba_fallida'], [{ statusCode: 403 }, 'vapid_rechazada'], [new Error('Socket timeout'), 'prueba_fallida']]) {
      const { handler, llamadas } = preparar({ emisor: { async enviar() { throw fallo } } })
      const r = await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion: SUS })
      assert.deepEqual([r.status, r.json.codigo], [502, codigo])
      assert.deepEqual(llamadas.confirmadas, [])
      assert.deepEqual(llamadas.retiradas, ['sus-1'])
    }
  })
  test('endpoints arbitrarios o datos inválidos: 400 sin tocar la base ni contactar el host', async () => {
    const { handler, llamadas } = preparar()
    for (const suscripcion of [{ ...SUS, endpoint: 'https://169.254.169.254/latest/meta-data' }, { ...SUS, endpoint: 'http://fcm.googleapis.com/x' },
      { ...SUS, keys: { p256dh: 'x', auth: AUTH } }, null]) {
      assert.equal((await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion })).status, 400)
    }
    assert.equal((await post(handler, 'token-asistente', { accion: 'otra' })).status, 400)
    assert.equal((await post(handler, 'token-asistente', 'no es json')).status, 400)
    assert.equal((await post(handler, 'token-asistente', JSON.stringify({ accion: 'estado', endpoint: EP, relleno: 'x'.repeat(5000) }))).status, 400)
    assert.deepEqual([llamadas.registros.length, llamadas.envios.length], [0, 0])
  })
  test('suscripción de otra cuenta o límite de dispositivos: 409 con mensaje claro', async () => {
    for (const codigo of ['suscripcion_ajena', 'limite_dispositivos']) {
      const { handler, llamadas } = preparar({ registrar: () => { const e = new Error(codigo); e.codigo = codigo; throw e } })
      const r = await post(handler, 'token-gerente', { accion: 'suscribir', suscripcion: SUS })
      assert.deepEqual([r.status, r.json.codigo], [409, codigo])
      assert.ok(r.json.error)
      assert.equal(llamadas.envios.length, 0)
    }
  })
  test('estado y quitar: solo con el usuario de la sesión', async () => {
    const { handler, llamadas } = preparar()
    assert.equal((await post(handler, 'token-asistente', { accion: 'estado', endpoint: EP })).json.estado, 'confirmada')
    assert.equal((await post(handler, 'token-gerente', { accion: 'estado', endpoint: EP })).json.estado, 'inexistente')
    assert.equal((await post(handler, 'token-gerente', { accion: 'quitar', endpoint: EP })).json.quitada, false)
    assert.equal((await post(handler, 'token-asistente', { accion: 'quitar', endpoint: EP })).json.quitada, true)
    assert.deepEqual(llamadas.quitadas, [['g1', EP], ['a1', EP]])
    assert.equal((await post(handler, 'token-asistente', { accion: 'quitar', endpoint: 'https://otro.example/x' })).status, 400)
  })
  test('sin claves VAPID no se suscribe (503); otros métodos: 405', async () => {
    const { handler, llamadas } = preparar({ env: { ...ENV, VAPID_PRIVATE_KEY: '' } })
    assert.equal((await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion: SUS })).status, 503)
    assert.equal(llamadas.registros.length, 0)
    const r = await pedir(handler, { method: 'PUT' })
    assert.deepEqual([r.status, r.headers.allow], [405, 'GET, POST'])
  })
})

test('los registros del servidor no contienen endpoints, claves ni secretos', async () => {
  const { handler } = preparar({ emisor: { async enviar() { throw { statusCode: 500, body: 'detalle interno' } } } })
  await post(handler, 'token-asistente', { accion: 'suscribir', suscripcion: SUS })
  assert.ok(logs.length > 0)
  for (const l of logs) for (const x of [EP, P256, AUTH, 'privada-prueba', SECRETO, 'detalle interno']) assert.ok(!l.includes(x), l)
})
