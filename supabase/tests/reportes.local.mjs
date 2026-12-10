// Reporte mensual contra Supabase LOCAL (PostgreSQL real, GoTrue y PostgREST): concurrencia real de reservas y
// recorrido completo del endpoint con transporte SMTP SIMULADO (no contacta ningún servidor de correo).
// Uso (ver docs/backend/reportes.md): LOCAL_SUPABASE_URL, LOCAL_SUPABASE_ANON_KEY y LOCAL_SUPABASE_SERVICE_KEY de
// `npx.cmd --yes supabase@3.5.0 status -o json`. Solo admite http://127.0.0.1:55321.
// Nota: los envíos manuales tienen un límite de 3 cada 10 minutos; repetir la prueba seguido puede dar limite_envios.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { crearManejador } from '../../api/reporte-mensual.js'

const url = process.env.LOCAL_SUPABASE_URL
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_KEY
if (url !== 'http://127.0.0.1:55321' || !anonKey || !serviceKey) throw new Error('Se requieren credenciales del Supabase local en 127.0.0.1:55321')
const opciones = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, serviceKey, opciones)
const ok = ({ data, error }) => { if (error) throw error; return data }

// Meses de prueba en el pasado lejano, distintos en cada ejecución
const anio = 2000 + Math.floor(Math.random() * 20)
const MES_A = `${anio}-03`, MES_B = `${anio}-05`, MES_C = `${anio}-07`

// ── Cuentas sintéticas ───────────────────────────────────────────────────────
const sufijo = randomUUID().slice(0, 8)
const clave = randomBytes(24).toString('base64url')
const tokens = {}
for (const rol of ['gerente', 'asistente']) {
  const email = `reportes-${rol}-${sufijo}@example.test`
  ok(await admin.auth.admin.createUser({ email, password: clave, email_confirm: true, app_metadata: { rol } }))
  const c = createClient(url, anonKey, opciones)
  tokens[rol] = { cliente: c, token: ok(await c.auth.signInWithPassword({ email, password: clave })).session.access_token }
}
const gerente = tokens.gerente.cliente
const idGerente = ok(await gerente.auth.getUser()).user.id
const prefsAntes = ok(await gerente.from('preferencias').select('correo_reportes').single())
ok(await gerente.from('preferencias').update({ correo_reportes: 'destino-sintetico@example.test' }).eq('id', true))

try {
  // ── 1. Concurrencia real: 12 reservas automáticas simultáneas del mismo mes → exactamente una ──
  const intentos = await Promise.all(Array.from({ length: 12 }, () => admin.rpc('reservar_reporte', { p_mes: MES_A, p_origen: 'automatico' })))
  const exitos = intentos.filter((r) => !r.error)
  assert.equal(exitos.length, 1, 'una sola reserva automática por mes')
  assert.ok(intentos.filter((r) => r.error).every((r) => r.error.message === 'ya_registrado'))
  ok(await admin.rpc('finalizar_reporte', { p_id: exitos[0].data[0].id, p_estado: 'fallido', p_error: 'prueba' }))
  console.log('✔ 12 reservas automáticas concurrentes: 1 aceptada, 11 rechazadas (ya_registrado)')

  // ── 2. Manuales simultáneos con solicitudes distintas → uno a la vez ──
  const manuales = await Promise.all(Array.from({ length: 4 }, () => admin.rpc('reservar_reporte', { p_mes: MES_A, p_origen: 'manual', p_solicitud: randomUUID(), p_solicitado_por: idGerente })))
  const manualOk = manuales.filter((r) => !r.error)
  assert.equal(manualOk.length, 1)
  assert.ok(manuales.filter((r) => r.error).every((r) => ['envio_en_curso', 'limite_envios'].includes(r.error.message)))
  ok(await admin.rpc('finalizar_reporte', { p_id: manualOk[0].data[0].id, p_estado: 'fallido', p_error: 'prueba' }))
  console.log('✔ 4 envíos manuales concurrentes: 1 aceptado, el resto esperando su turno')

  // ── 3. Permisos reales vía PostgREST ──
  for (const rol of ['gerente', 'asistente']) {
    const r = await tokens[rol].cliente.rpc('reservar_reporte', { p_mes: MES_A, p_origen: 'automatico' })
    assert.ok(r.error, `${rol} no puede reservar`)
  }
  const anon = createClient(url, anonKey, opciones)
  assert.ok((await anon.rpc('finalizar_reporte', { p_id: randomUUID(), p_estado: 'enviado' })).error)
  assert.ok(ok(await gerente.from('reportes_enviados').select('id').eq('mes', MES_A)).length >= 2, 'el gerente lee el registro')
  assert.equal(ok(await tokens.asistente.cliente.from('reportes_enviados').select('id').eq('mes', MES_A)).length, 0)
  console.log('✔ funciones solo para el servidor; el gerente lee el registro y el asistente no')

  // ── 4. Endpoint completo con SMTP simulado ──
  const carpeta = mkdtempSync(path.join(tmpdir(), 'reporte-simulado-'))
  const env = { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey, CRON_SECRET: randomBytes(24).toString('hex'), REPORTE_SMTP: 'simulado', REPORTE_SMTP_DIR: carpeta }
  const pedir = async (handler, { method, authorization, body }) => {
    const res = { statusCode: 0, cuerpo: '', setHeader() {}, end(t) { this.cuerpo = t } }
    await handler({ method, headers: authorization ? { authorization } : {}, body }, res)
    return { status: res.statusCode, json: JSON.parse(res.cuerpo) }
  }
  const handler = crearManejador({ env })
  const cuerpo = { mes: MES_B, solicitud: randomUUID() }
  assert.equal((await pedir(handler, { method: 'POST', body: cuerpo })).status, 401)
  assert.equal((await pedir(handler, { method: 'POST', authorization: `Bearer ${tokens.asistente.token}`, body: cuerpo })).status, 403)
  const manual = await pedir(handler, { method: 'POST', authorization: `Bearer ${tokens.gerente.token}`, body: cuerpo })
  assert.deepEqual([manual.status, manual.json.estado, manual.json.destinatario], [200, 'enviado', 'de***@example.test'])
  assert.equal((await pedir(handler, { method: 'POST', authorization: `Bearer ${tokens.gerente.token}`, body: cuerpo })).json.codigo, 'solicitud_repetida')
  const filaManual = ok(await gerente.from('reportes_enviados').select('estado,origen,solicitado_por,destinatario,mensaje_id,enviado_en').eq('solicitud_id', cuerpo.solicitud).single())
  assert.deepEqual([filaManual.estado, filaManual.origen, filaManual.solicitado_por, filaManual.destinatario], ['enviado', 'manual', idGerente, 'de***@example.test'])
  assert.ok(filaManual.mensaje_id && filaManual.enviado_en)
  const pdf = readFileSync(path.join(carpeta, `reporte-pagos-castillo-${MES_B}.pdf`), 'latin1')
  assert.match(pdf, /^%PDF-1\.4/)
  assert.match(pdf, /Reporte enviado por correo/)
  console.log('✔ envío manual del gerente: sesión y rol validados en el servidor, registro enviado, PDF generado')

  // Cron: el día 1 (Lima) del mes siguiente a MES_C envía MES_C; una segunda ejecución se omite
  const siguiente = `${anio}-08-01T10:00:00Z`
  const cron = crearManejador({ env, ahora: () => new Date(siguiente) })
  assert.equal((await pedir(cron, { method: 'GET', authorization: 'Bearer incorrecto' })).status, 401)
  const primera = await pedir(cron, { method: 'GET', authorization: `Bearer ${env.CRON_SECRET}` })
  assert.deepEqual([primera.status, primera.json.estado, primera.json.mes], [200, 'enviado', MES_C])
  const segunda = await pedir(cron, { method: 'GET', authorization: `Bearer ${env.CRON_SECRET}` })
  assert.deepEqual([segunda.json.estado, segunda.json.codigo], ['omitido', 'ya_registrado'])
  const [repetidas] = await Promise.all([Promise.all(Array.from({ length: 5 }, () => pedir(cron, { method: 'GET', authorization: `Bearer ${env.CRON_SECRET}` })))])
  assert.ok(repetidas.every((r) => r.json.estado === 'omitido'))
  assert.equal(readdirSync(carpeta).filter((f) => f.includes(MES_C)).length, 1)
  console.log('✔ cron: envía el mes anterior una vez; ejecuciones repetidas y concurrentes se omiten')

  // Sin destinatario configurado: no envía y lo registra
  ok(await gerente.from('preferencias').update({ correo_reportes: null }).eq('id', true))
  const sinCorreo = await pedir(handler, { method: 'POST', authorization: `Bearer ${tokens.gerente.token}`, body: { mes: MES_A, solicitud: randomUUID() } })
  assert.deepEqual([sinCorreo.status, sinCorreo.json.estado], [409, 'sin_destinatario'])
  console.log('✔ sin correo configurado: no se envía y queda registrado como sin_destinatario')
} finally {
  ok(await gerente.from('preferencias').update({ correo_reportes: prefsAntes.correo_reportes }).eq('id', true))
}
console.log('Pruebas locales del reporte mensual: correctas')
