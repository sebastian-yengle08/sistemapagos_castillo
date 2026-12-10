// Avisos push contra Supabase LOCAL (PostgreSQL real, GoTrue y PostgREST): sesión y rol reales, RLS y permisos,
// separación entre usuarios, vencimientos de hoy, exclusiones, concurrencia real del cron e idempotencia.
// El ENVÍO es SIMULADO (emisor falso): no contacta ningún servicio push. La prueba con un navegador real está en
// docs/backend/avisos-push.md.
// Uso: LOCAL_SUPABASE_URL, LOCAL_SUPABASE_ANON_KEY y LOCAL_SUPABASE_SERVICE_KEY de
// `npx.cmd --yes supabase@3.5.0 status -o json`. Solo admite http://127.0.0.1:55321.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { crearManejador } from '../../api/avisos-push.js'
import { clienteServicio, crearRepositorioPush, verificarSesion } from '../../api/_lib/repositorio.js'

const url = process.env.LOCAL_SUPABASE_URL
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_KEY
if (url !== 'http://127.0.0.1:55321' || !anonKey || !serviceKey) throw new Error('Se requieren credenciales del Supabase local en 127.0.0.1:55321')
const opciones = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, serviceKey, opciones)
const ok = ({ data, error }) => { if (error) throw error; return data }

const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const AHORA = new Date(`${hoy}T14:10:00Z`)   // 09:10 en Lima, mismo día civil que la base
const vapid = webpush.generateVAPIDKeys()     // claves solo para esta prueba (no son las de producción)
const env = {
  CRON_SECRET: randomBytes(24).toString('hex'), VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey,
  VAPID_PUBLIC_KEY: vapid.publicKey, VITE_VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey, VAPID_SUBJECT: 'mailto:avisos@example.test',
}

// Emisor simulado: registra cada envío; un endpoint que termina en "-expirada" responde 410
const enviados = []
const emisor = { async enviar(s, carga) { if (s.endpoint.endsWith('-expirada')) throw { statusCode: 410 }; enviados.push({ endpoint: s.endpoint, ...carga }) } }
const handler = crearManejador({ env, ahora: () => AHORA, dependencias: { repo: () => crearRepositorioPush(clienteServicio(env)), emisor: () => emisor, verificar: (t) => verificarSesion(t, env) } })
async function pedir({ method = 'POST', authorization, body } = {}) {
  const res = { statusCode: 0, headers: {}, cuerpo: '', setHeader(k, v) { this.headers[k.toLowerCase()] = v }, end(t) { this.cuerpo = t } }
  await handler({ method, headers: authorization ? { authorization } : {}, body }, res)
  return { status: res.statusCode, json: JSON.parse(res.cuerpo || '{}') }
}

const sufijo = randomUUID().slice(0, 8)
const suscripcion = (n) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/prueba-local-${sufijo}-${n}`,
  keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') },
})

// ── Cuentas sintéticas ───────────────────────────────────────────────────────
const clave = randomBytes(24).toString('base64url')
const cuentas = {}
for (const rol of ['gerente', 'asistente', 'sinrol']) {
  const email = `push-${rol}-${sufijo}@example.test`
  const u = ok(await admin.auth.admin.createUser({ email, password: clave, email_confirm: true, app_metadata: rol === 'sinrol' ? {} : { rol } }))
  const c = createClient(url, anonKey, opciones)
  cuentas[rol] = { id: u.user.id, cliente: c, token: ok(await c.auth.signInWithPassword({ email, password: clave })).session.access_token }
}
const bearer = (rol) => `Bearer ${cuentas[rol].token}`
const gerente = cuentas.gerente.cliente, asistente = cuentas.asistente.cliente
const prefsAntes = ok(await gerente.from('preferencias').select('notificaciones').single())
const recibosCreados = []

try {
  // 1 · Acceso directo desde el cliente: cerrado
  for (const c of [gerente, asistente, createClient(url, anonKey, opciones)]) {
    for (const t of ['push_suscripciones', 'push_envios']) {
      const r = await c.from(t).select('*')
      assert.ok(r.error || r.data.length === 0, `${t} no debe ser legible desde el cliente`)
    }
    const rpc = await c.rpc('registrar_suscripcion_push', { p_usuario: cuentas.asistente.id, p_endpoint: suscripcion(0).endpoint, p_p256dh: 'x', p_auth: 'x' })
    assert.ok(rpc.error, 'las funciones de push no son ejecutables por el cliente')
    assert.ok((await c.rpc('avisos_push_del_dia', { p_fecha: hoy })).error)
  }
  console.log('✔ tablas y funciones de push cerradas para anon y authenticated (PostgREST real)')

  // 2 · Suscripciones con sesión real; separación entre usuarios
  const sA = suscripcion('asistente'), sG = suscripcion('gerente'), sA2 = suscripcion('asistente-2'), sX = suscripcion('expirada')
  assert.equal((await pedir({ body: { accion: 'suscribir', suscripcion: sA } })).status, 401, 'sin sesión')
  assert.equal((await pedir({ authorization: bearer('sinrol'), body: { accion: 'suscribir', suscripcion: sA } })).status, 403, 'cuenta sin rol')
  for (const [rol, s] of [['asistente', sA], ['asistente', sA2], ['gerente', sG]]) {
    const r = await pedir({ authorization: bearer(rol), body: { accion: 'suscribir', suscripcion: s } })
    assert.deepEqual([r.status, r.json.estado], [200, 'confirmada'], `${rol}: ${JSON.stringify(r.json)}`)
  }
  assert.equal(enviados.filter((e) => e.tipo === 'prueba').length, 3, 'cada activación envía un aviso de prueba')
  const estado = async (rol, s) => (await pedir({ authorization: bearer(rol), body: { accion: 'estado', endpoint: s.endpoint } })).json.estado
  assert.equal(await estado('asistente', sA), 'confirmada')
  assert.equal(await estado('gerente', sA), 'ajena')
  assert.deepEqual([(await pedir({ authorization: bearer('gerente'), body: { accion: 'suscribir', suscripcion: sA } })).status], [409], 'no se apropia de otra')
  assert.equal((await pedir({ authorization: bearer('gerente'), body: { accion: 'quitar', endpoint: sA.endpoint } })).json.quitada, false)
  assert.equal(await estado('asistente', sA), 'confirmada', 'la del asistente sigue intacta')
  const filas = ok(await admin.from('push_suscripciones').select('usuario_id, confirmada_en').like('endpoint', `%${sufijo}%`))
  assert.equal(filas.length, 3)
  assert.ok(filas.every((f) => f.confirmada_en))
  console.log('✔ suscripción con sesión y rol reales; varios dispositivos; nadie administra las de otro')

  // Un dispositivo cuyo aviso de prueba falla no queda registrado
  const fallida = await pedir({ authorization: bearer('asistente'), body: { accion: 'suscribir', suscripcion: sX } })
  assert.deepEqual([fallida.status, fallida.json.codigo], [502, 'prueba_fallida'])
  assert.equal(await estado('asistente', sX), 'inexistente')
  console.log('✔ sin confirmación del aviso de prueba no se activa')

  // 3 · Obligaciones de hoy: pendiente, pagada, cancelada y de otro día
  const crear = async (fecha) => {
    const id = `r_push_${randomUUID().replace(/-/g, '').slice(0, 20)}`
    ok(await asistente.from('recibos').insert({ id, tipo: 'Servicio', empresa: 'Prueba Push', codigo: `PUSH-${randomBytes(4).toString('hex')}`, fecha_limite: fecha, monto: 10 }))
    recibosCreados.push(id)
    return id
  }
  // Precondición: la base local no debe tener ya 3 o más obligaciones pendientes que vencen hoy (habría resumen)
  const previas = ok(await admin.from('recibos').select('id').eq('fecha_limite', hoy).eq('estado', 'Pendiente').is('cancelado_en', null))
  assert.ok(previas.length < 3, `la base local ya tiene ${previas.length} obligaciones pendientes que vencen hoy`)
  const pendiente = await crear(hoy)
  const pagada = await crear(hoy); ok(await admin.from('recibos').update({ estado: 'Pagado' }).eq('id', pagada))
  const cancelada = await crear(hoy); ok(await admin.from('recibos').update({ cancelado_en: new Date().toISOString() }).eq('id', cancelada))
  const manana = new Date(Date.parse(`${hoy}T12:00:00Z`) + 86400000).toISOString().slice(0, 10)
  const otroDia = await crear(manana)

  // Con avisos desactivados no se envía nada
  ok(await gerente.from('preferencias').update({ notificaciones: false }).eq('id', true))
  const cron = () => pedir({ method: 'GET', authorization: `Bearer ${env.CRON_SECRET}` })
  assert.equal((await pedir({ method: 'GET', authorization: 'Bearer otro' })).status, 401)
  assert.deepEqual([(await cron()).json.codigo], ['avisos_desactivados'])

  // Activados: 5 ejecuciones simultáneas → un solo aviso por dispositivo y obligación
  ok(await gerente.from('preferencias').update({ notificaciones: true }).eq('id', true))
  enviados.length = 0
  const resultados = await Promise.all(Array.from({ length: 5 }, cron))
  assert.ok(resultados.every((r) => r.status === 200), JSON.stringify(resultados.map((r) => r.json)))
  const propios = enviados.filter((e) => e.endpoint.includes(sufijo))
  const deEsta = (rid) => propios.filter((e) => e.url === `/recibos/${rid}`)
  assert.deepEqual(deEsta(pendiente).map((e) => e.endpoint).sort(), [sA.endpoint, sA2.endpoint, sG.endpoint].sort(),
    'gerente y asistente (2 dispositivos) reciben un aviso, una sola vez pese a 5 ejecuciones simultáneas')
  for (const rid of [pagada, cancelada, otroDia]) assert.equal(deEsta(rid).length, 0, `no avisa ${rid}`)
  assert.ok(propios.every((e) => !/Prueba Push|10\.00|S\//.test(JSON.stringify(e))), 'sin empresa ni importe')
  const registro = ok(await admin.from('push_envios').select('estado, recibo_id').eq('recibo_id', pendiente))
  assert.deepEqual(registro.map((r) => r.estado), ['enviado', 'enviado', 'enviado'])
  // Una ejecución posterior el mismo día no repite
  enviados.length = 0
  await cron()
  assert.equal(enviados.filter((e) => e.endpoint.includes(sufijo) && e.url === `/recibos/${pendiente}`).length, 0)
  console.log('✔ cron: vencimientos reales de hoy; excluye pagadas, canceladas y otras fechas; sin duplicados (5 simultáneas + 1 posterior)')

  // 4 · Suscripción expirada (410): se registra y se elimina
  const idA2 = ok(await admin.from('push_suscripciones').select('id').eq('endpoint', sA2.endpoint).single()).id
  ok(await admin.from('push_suscripciones').update({ endpoint: `${sA2.endpoint}-expirada`, datos: { endpoint: `${sA2.endpoint}-expirada`, keys: sA2.keys } }).eq('id', idA2))
  const nueva = await crear(hoy)
  await cron()
  assert.equal(ok(await admin.from('push_suscripciones').select('id').eq('id', idA2)).length, 0, 'la suscripción expirada se elimina')
  // Con la obligación nueva puede haber más de 3 vencimientos hoy en la base local: entonces el aviso es un resumen
  const registroA2 = ok(await admin.from('push_envios').select('estado, recibo_id').eq('suscripcion_id', idA2).eq('fecha', hoy))
  assert.equal(registroA2.filter((r) => r.estado === 'expirada').length, 1, JSON.stringify(registroA2))
  assert.ok(registroA2.every((r) => r.recibo_id !== nueva || r.estado === 'expirada'))
  console.log('✔ suscripción expirada (410): registrada y eliminada; los demás dispositivos siguen')

  // 5 · Una cuenta bloqueada deja de recibir de inmediato; quitar el propio dispositivo
  ok(await admin.auth.admin.updateUserById(cuentas.gerente.id, { ban_duration: '24h' }))
  const filasDia = ok(await admin.rpc('avisos_push_del_dia', { p_fecha: hoy })).filter((f) => f.endpoint.includes(sufijo))
  assert.ok(filasDia.every((f) => f.usuario_id !== cuentas.gerente.id), 'el gerente bloqueado no figura')
  ok(await admin.auth.admin.updateUserById(cuentas.gerente.id, { ban_duration: 'none' }))
  assert.equal((await pedir({ authorization: bearer('asistente'), body: { accion: 'quitar', endpoint: sA.endpoint } })).json.quitada, true)
  assert.equal(await estado('asistente', sA), 'inexistente')
  console.log('✔ cuenta bloqueada sin avisos; el dueño desactiva su dispositivo')
} finally {
  ok(await gerente.from('preferencias').update({ notificaciones: prefsAntes.notificaciones }).eq('id', true))
  const ids = ok(await admin.from('push_suscripciones').select('id').like('endpoint', `%${sufijo}%`)).map((f) => f.id)
  if (recibosCreados.length) ok(await admin.from('push_envios').delete().in('recibo_id', recibosCreados))
  if (ids.length) ok(await admin.from('push_suscripciones').delete().in('id', ids))
  if (recibosCreados.length) ok(await admin.from('recibos').delete().in('id', recibosCreados))
  for (const c of Object.values(cuentas)) await admin.auth.admin.deleteUser(c.id)
}
console.log('Pruebas locales de avisos push: correctas (envío simulado)')
