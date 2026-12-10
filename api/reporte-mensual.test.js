import test, { describe, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { crearManejador } from './reporte-mensual.js'

const SECRETO = 'secreto-de-cron-de-prueba-1234567890'
const ENV = {
  CRON_SECRET: SECRETO, VITE_SUPABASE_URL: 'http://supabase.local', VITE_SUPABASE_ANON_KEY: 'anon-prueba',
  SUPABASE_SERVICE_ROLE_KEY: 'servicio-prueba', GMAIL_USER: 'emisor@gmail.com', GMAIL_APP_PASSWORD: 'clave-gmail-prueba',
}
const USUARIOS = { 'token-gerente': { ok: true, usuarioId: 'g1' }, 'token-asistente': { ok: false, codigo: 'solo_gerente' } }
const SOLICITUD = '6f1c2a5e-3b4d-4c7e-9a10-1b2c3d4e5f60'

function preparar({ env = ENV, ahora = '2026-12-01T10:00:00Z', reservar } = {}) {
  const llamadas = { reservas: [], correos: [] }
  const repo = {
    async reservar(p) { llamadas.reservas.push(p); if (reservar) return reservar(p); return { id: 'x1', intento: 1 } },
    async marcarInicioSmtp() {}, async finalizar() {},
    async leerDatos() { return { recibos: [], pagos: [], transacciones: [] } },
    async leerDestinatario() { return 'gerente@empresa.pe' },
  }
  const transporte = { async sendMail(m) { llamadas.correos.push(m); return { accepted: [m.to], rejected: [], messageId: '<id>' } } }
  const handler = crearManejador({ env, ahora: () => new Date(ahora), dependencias: { repo: () => repo, transporte: () => transporte, verificar: async (t) => USUARIOS[t] ?? { ok: false, codigo: 'sin_sesion' } } })
  return { handler, llamadas }
}
async function pedir(handler, { method = 'GET', authorization, body } = {}) {
  const res = { statusCode: 0, headers: {}, cuerpo: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v }, end(t) { this.cuerpo = t } }
  await handler({ method, headers: authorization ? { authorization } : {}, body }, res)
  return { status: res.statusCode, json: JSON.parse(res.cuerpo || '{}'), headers: res.headers }
}

let logs
const original = console.error
beforeEach(() => { logs = []; console.error = (...a) => logs.push(a.join(' ')) })
afterEach(() => { console.error = original })

describe('endpoint cron', () => {
  test('sin cabecera o con secreto incorrecto responde 401 y no envía', async () => {
    const { handler, llamadas } = preparar()
    assert.equal((await pedir(handler)).status, 401)
    assert.equal((await pedir(handler, { authorization: 'Bearer otro' })).status, 401)
    assert.equal((await pedir(handler, { authorization: SECRETO })).status, 401)
    assert.equal(llamadas.reservas.length, 0)
  })
  test('sin CRON_SECRET configurado rechaza toda llamada', async () => {
    const { handler, llamadas } = preparar({ env: { ...ENV, CRON_SECRET: '' } })
    assert.equal((await pedir(handler, { authorization: 'Bearer ' })).status, 503)
    assert.equal(llamadas.reservas.length, 0)
  })
  test('con el secreto correcto el día 1 (Lima) reserva el mes anterior como automático y envía', async () => {
    const { handler, llamadas } = preparar({ ahora: '2027-01-01T10:00:00Z' })
    const r = await pedir(handler, { authorization: `Bearer ${SECRETO}` })
    assert.equal(r.status, 200)
    assert.deepEqual([r.json.estado, r.json.mes], ['enviado', '2026-12'])
    assert.deepEqual(llamadas.reservas[0], { mes: '2026-12', origen: 'automatico', solicitud: null, solicitadoPor: null })
    assert.equal(llamadas.correos.length, 1)
  })
  test('fuera de los días 1 a 3 no hace nada', async () => {
    const { handler, llamadas } = preparar({ ahora: '2026-12-15T10:00:00Z' })
    const r = await pedir(handler, { authorization: `Bearer ${SECRETO}` })
    assert.deepEqual([r.status, r.json.estado, r.json.codigo], [200, 'omitido', 'fuera_de_ventana'])
    assert.equal(llamadas.reservas.length, 0)
  })
  test('un mes ya registrado se omite (duplicado automático) sin enviar', async () => {
    const { handler, llamadas } = preparar({ reservar: () => { throw Object.assign(new Error('ya_registrado'), { codigo: 'ya_registrado' }) } })
    const r = await pedir(handler, { authorization: `Bearer ${SECRETO}` })
    assert.deepEqual([r.status, r.json.estado], [200, 'omitido'])
    assert.equal(llamadas.correos.length, 0)
  })
})

describe('envío manual', () => {
  test('sin sesión → 401; asistente → 403; nunca se reserva', async () => {
    const { handler, llamadas } = preparar()
    const body = { mes: '2026-11', solicitud: SOLICITUD }
    assert.equal((await pedir(handler, { method: 'POST', body })).status, 401)
    assert.equal((await pedir(handler, { method: 'POST', authorization: 'Bearer token-falso', body })).status, 401)
    assert.equal((await pedir(handler, { method: 'POST', authorization: 'Bearer token-asistente', body })).status, 403)
    // un rol enviado por el cliente no cambia nada
    assert.equal((await pedir(handler, { method: 'POST', authorization: 'Bearer token-asistente', body: { ...body, rol: 'gerente' } })).status, 403)
    // el secreto del cron no sirve para el envío manual
    assert.equal((await pedir(handler, { method: 'POST', authorization: `Bearer ${SECRETO}`, body })).status, 401)
    assert.equal(llamadas.reservas.length, 0)
  })
  test('el gerente envía: la reserva lleva su id del servidor y la solicitud', async () => {
    const { handler, llamadas } = preparar()
    const r = await pedir(handler, { method: 'POST', authorization: 'Bearer token-gerente', body: JSON.stringify({ mes: '2026-11', solicitud: SOLICITUD }) })
    assert.equal(r.status, 200)
    assert.deepEqual([r.json.ok, r.json.estado, r.json.destinatario], [true, 'enviado', 'ge***@empresa.pe'])
    assert.deepEqual(llamadas.reservas[0], { mes: '2026-11', origen: 'manual', solicitud: SOLICITUD, solicitadoPor: 'g1' })
    assert.equal(r.headers['cache-control'], 'no-store')
  })
  test('valida mes y solicitud', async () => {
    const { handler } = preparar()
    for (const body of [{ mes: '2026-13', solicitud: SOLICITUD }, { mes: '2026-11' }, { mes: '2026-11', solicitud: 'no-uuid' }]) {
      assert.equal((await pedir(handler, { method: 'POST', authorization: 'Bearer token-gerente', body })).status, 400)
    }
  })
  test('límites y duplicados se informan con su código', async () => {
    for (const [codigo, http] of [['limite_envios', 429], ['envio_en_curso', 409], ['solicitud_repetida', 409], ['mes_futuro', 400]]) {
      const { handler, llamadas } = preparar({ reservar: () => { throw Object.assign(new Error(codigo), { codigo }) } })
      const r = await pedir(handler, { method: 'POST', authorization: 'Bearer token-gerente', body: { mes: '2026-11', solicitud: SOLICITUD } })
      assert.deepEqual([r.status, r.json.codigo], [http, codigo])
      assert.equal(llamadas.correos.length, 0)
    }
  })
  test('sin credenciales de Gmail no intenta enviar', async () => {
    const { handler, llamadas } = preparar({ env: { ...ENV, GMAIL_APP_PASSWORD: '' } })
    const r = await pedir(handler, { method: 'POST', authorization: 'Bearer token-gerente', body: { mes: '2026-11', solicitud: SOLICITUD } })
    assert.equal(r.status, 503)
    assert.equal(llamadas.reservas.length, 0)
  })
  test('sin URL o clave pública de Supabase responde 503 (configuración), no 500 ni 401', async () => {
    const { handler, llamadas } = preparar({ env: { ...ENV, VITE_SUPABASE_ANON_KEY: '' } })
    const r = await pedir(handler, { method: 'POST', authorization: 'Bearer token-gerente', body: { mes: '2026-11', solicitud: SOLICITUD } })
    assert.deepEqual([r.status, r.json.codigo], [503, 'configuracion_incompleta'])
    assert.equal(llamadas.reservas.length, 0)
  })
  test('otros métodos → 405', async () => {
    const { handler } = preparar()
    assert.equal((await pedir(handler, { method: 'DELETE' })).status, 405)
  })
})

test('los registros del servidor no contienen secretos, correos ni importes', async () => {
  const { handler } = preparar({ reservar: () => { throw new TypeError(`fallo con ${ENV.SUPABASE_SERVICE_ROLE_KEY}`) } })
  await pedir(handler, { method: 'POST', authorization: 'Bearer token-gerente', body: { mes: '2026-11', solicitud: SOLICITUD } })
  const env2 = { ...ENV, GMAIL_APP_PASSWORD: '' }
  await pedir(preparar({ env: env2 }).handler, { authorization: `Bearer ${SECRETO}` })
  const texto = logs.join('\n')
  for (const s of [SECRETO, ENV.SUPABASE_SERVICE_ROLE_KEY, ENV.GMAIL_APP_PASSWORD, 'gerente@empresa.pe', 'token-gerente']) assert.ok(!texto.includes(s), `log con ${s}`)
})
