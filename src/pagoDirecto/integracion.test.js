// Integración local: capa de servicio del frontend → manejador real de /api/pago-directo (crearManejador)
// → servicio real del backend (crearServicioDirecto) → Mercado Pago SIMULADO y repositorio en memoria que
// reproduce las reglas de las RPC directo_* de la migración 20261211000013. No hay red ni credenciales.
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { crearManejador } from '../../api/pago-directo.js'
import { crearServicioPagoDirecto } from './servicio.js'
import { ejecutarOperacion } from './operar.js'
import { accionesPermitidas, construirTarjeta } from './fases.js'

const PROVEEDOR = '11111111-1111-4111-8111-111111111111'
const COLLECTOR = '456'
const ENV = { DIRECT_PAYMENTS_ENABLED: 'true', SUPABASE_URL: 'http://127.0.0.1:55321', VITE_SUPABASE_ANON_KEY: 'publica-local', SUPABASE_SERVICE_ROLE_KEY: 'servicio-local', MP_RIOS_SANDBOX_ACCESS_TOKEN: 'TEST-simulado', MP_RIOS_PROVEEDOR_ID: PROVEEDOR, MP_RIOS_SANDBOX_COLLECTOR_ID: COLLECTOR }
const USUARIOS = { gerente: { ok: true, rol: 'gerente', usuarioId: 'u-gerente' }, asistente: { ok: true, rol: 'asistente', usuarioId: 'u-asistente' } }
const ABIERTOS = ['creada', 'procesando', 'incierta']
const fallo = (codigo) => Object.assign(new Error(codigo), { codigo })

function crearEntorno({ habilitado = true, produccion = false } = {}) {
  const recibos = new Map(), pagos = [], txs = new Map()
  const rol = (actor) => Object.values(USUARIOS).find((u) => u.usuarioId === actor)?.rol
  const repo = {
    async categoria(reciboId) { return recibos.get(reciboId)?.tipo },
    async reservar(reciboId, proveedor, collector, actor, entorno, limite) {
      if (rol(actor) !== 'gerente') throw fallo('rol_invalido')
      const r = recibos.get(reciboId)
      if (!r || r.estado === 'Pagado' || r.cancelado_en || pagos.some((p) => p.recibo_id === reciboId)) throw fallo('obligacion_no_disponible')
      if (r.prestamo_id) throw fallo('prestamo_no_admitido')
      if (r.proveedor_id !== proveedor) throw fallo('proveedor_no_habilitado')
      if (entorno === 'produccion' && r.monto > limite) throw fallo('limite_excedido')
      if ([...txs.values()].some((t) => t.recibo_id === reciboId && ABIERTOS.includes(t.estado))) throw fallo('pago_en_proceso')
      const t = { id: randomUUID(), recibo_id: reciboId, proveedor_id: proveedor, collector_esperado: collector, entorno, pasarela: 'mercadopago_directo', monto: r.monto, moneda: 'PEN', referencia_externa: randomUUID(), estado: 'procesando', directo_fase: 'autorizando', operacion_tipo: 'reserva', operacion_key: randomUUID(), payment_id: null, vence_en: null, iniciada_en: new Date().toISOString() }
      txs.set(t.id, t)
      return { ...t }
    },
    async iniciar(id, tipo, actor) {
      if (rol(actor) !== (tipo === 'captura' ? 'asistente' : 'gerente')) throw fallo('rol_invalido')
      const t = txs.get(id)
      if (!t || t.directo_fase !== 'autorizada' || !t.payment_id || !t.vence_en || Date.parse(t.vence_en) <= Date.now()) throw fallo('operacion_no_disponible')
      Object.assign(t, { directo_fase: tipo === 'captura' ? 'capturando' : 'cancelando', operacion_tipo: tipo, operacion_key: randomUUID() })
      return { ...t }
    },
    async incierta(id, key) { const t = txs.get(id); if (t && t.operacion_key === key && ABIERTOS.includes(t.estado)) Object.assign(t, { estado: 'incierta', directo_fase: 'incierta' }) },
    async observar(id, key) { const t = txs.get(id); if (!t || t.operacion_key !== key || !ABIERTOS.includes(t.estado)) throw fallo('operacion_obsoleta') },
    async guardarId(id, key, paymentId) { const t = txs.get(id); if (!t || t.operacion_key !== key) throw fallo('operacion_obsoleta'); t.payment_id = paymentId },
    async aplicar(id, key, ev) {
      const t = txs.get(id), r = recibos.get(t.recibo_id)
      if (t.operacion_key !== key) throw fallo('operacion_obsoleta')
      if (t.estado === 'aprobada') return { ...t }
      let fase = 'incierta'
      if (ev.status === 'authorized' && ev.status_detail === 'pending_capture' && ev.captured === false && t.operacion_tipo === 'reserva') {
        t.vence_en = new Date(Date.parse(ev.date_created) + 5 * 86400000).toISOString()
        fase = Date.parse(t.vence_en) > Date.now() ? 'autorizada' : 'vencida'
      } else if (ev.status === 'approved' && ev.status_detail === 'accredited' && ev.captured === true && t.operacion_tipo === 'captura') {
        pagos.push({ recibo_id: r.id, monto: t.monto, medio: 'Mercado Pago', origen: 'pasarela', transaccion_id: t.id })
        r.estado = 'Pagado'; fase = 'confirmada'
      } else if (ev.status === 'cancelled' && ev.captured === false) fase = ev.status_detail === 'expired' ? 'vencida_confirmada' : 'cancelada'
      else if (ev.status === 'rejected' && ev.captured === false) fase = 'rechazada'
      Object.assign(t, { payment_id: ev.id, directo_fase: fase, proveedor_estado: ev.status, proveedor_detalle: ev.status_detail, captured: ev.captured, verificada_en: new Date().toISOString(), tarjeta_ultimos4: ev.ultimos4 ?? null,
        estado: fase === 'confirmada' ? 'aprobada' : fase === 'rechazada' ? 'rechazada' : ['cancelada', 'vencida_confirmada'].includes(fase) ? 'fallida' : fase === 'incierta' ? 'incierta' : 'procesando' })
      return { ...t }
    },
    async leer(id) { const t = txs.get(id); return t ? { ...t } : null },
    async porRecibo(reciboId) { return [...txs.values()].filter((t) => t.recibo_id === reciboId).reverse().map((t) => ({ ...t })) },
    async listar(proveedor, collector) { return [...txs.values()].filter((t) => t.proveedor_id === proveedor && t.collector_esperado === collector && t.directo_fase === 'autorizada' && Date.parse(t.vence_en) > Date.now()).map((t) => ({ ...t })) },
  }

  // Mercado Pago simulado. `fallas` permite provocar rechazos, respuestas perdidas o reservas antiguas.
  const pagosMp = new Map(), fallas = {}
  let siguiente = 1000
  const copia = (p) => ({ data: { ...p }, requestId: null })
  const mp = {
    llamadas: [],
    async cuenta(c) { return c === COLLECTOR },
    async crear(body) {
      mp.llamadas.push('crear')
      const p = { id: siguiente++, collector_id: Number(COLLECTOR), external_reference: body.external_reference, transaction_amount: body.transaction_amount, currency_id: 'PEN', live_mode: produccion,
        status: fallas.rechazar ? 'rejected' : 'authorized', status_detail: fallas.rechazar ? 'cc_rejected_other_reason' : 'pending_capture', captured: false,
        date_created: fallas.antigua ? new Date(Date.now() - 6 * 86400000).toISOString() : new Date().toISOString(), card: { last_four_digits: '0004' } }
      pagosMp.set(String(p.id), p)
      if (fallas.perderCreacion) throw new Error('timeout')
      return copia(p)
    },
    async consultar(id) { if (fallas.consultaFalla) throw new Error('timeout'); return copia(pagosMp.get(String(id))) },
    async capturar(id) {
      mp.llamadas.push('capturar')
      Object.assign(pagosMp.get(String(id)), { status: 'approved', status_detail: 'accredited', captured: true, date_approved: new Date().toISOString() })
      if (fallas.perderCaptura) throw new Error('timeout')
      return copia(pagosMp.get(String(id)))
    },
    async cancelar(id) { mp.llamadas.push('cancelar'); Object.assign(pagosMp.get(String(id)), { status: 'cancelled', status_detail: 'by_collector', captured: false }); return copia(pagosMp.get(String(id))) },
    async buscar(ref) { const r = [...pagosMp.values()].filter((p) => p.external_reference === ref); return r.length === 1 ? String(r[0].id) : null },
  }

  const env = produccion ? {DIRECT_PAYMENTS_MODE:'produccion',DIRECT_PAYMENTS_ENABLED:'true',DIRECT_PAYMENTS_PRODUCTION_CONFIRMED:'true',DIRECT_PAYMENTS_CAPTURE_ENABLED:'true',DIRECT_PAYMENTS_MAX_AMOUNT_PEN:'20',DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES:'60',DIRECT_PAYMENTS_ALLOWED_ORIGINS:'https://sistemapagos-castillo.vercel.app',SUPABASE_URL:'https://base.example',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_PRODUCTION_ACCESS_TOKEN:'APP_USR-falso',VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY:'APP_USR-publica',VITE_MP_RIOS_PROVEEDOR_ID:PROVEEDOR,MP_RIOS_PROVEEDOR_ID:PROVEEDOR,MP_RIOS_PRODUCTION_COLLECTOR_ID:COLLECTOR} : { ...ENV, DIRECT_PAYMENTS_ENABLED: habilitado ? 'true' : 'false' }
  const manejador = crearManejador({ env, dependencias: { verificar: async (token) => USUARIOS[token] ?? { ok: false, codigo: 'sin_sesion' }, repo, mp } })
  // fetch del navegador → manejador Node, con la misma forma de respuesta (status, json()).
  const fetchLocal = (opciones = {}) => async (url, init) => {
    if (opciones.cortar?.()) { await manejador(peticion(url, init), respuestaVacia()); throw new TypeError('Failed to fetch') }
    const res = respuestaVacia()
    const req=peticion(url, init); if (produccion) req.headers.origin='https://sistemapagos-castillo.vercel.app'
    await manejador(req, res)
    return { ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, json: async () => JSON.parse(res.cuerpo) }
  }
  const sesion = (rolSesion, opciones) => crearServicioPagoDirecto({ obtenerToken: async () => rolSesion, buscar: fetchLocal(opciones) })
  const nuevoRecibo = (datos = {}) => { const r = { id: `REC-${randomUUID().slice(0, 8)}`, tipo: 'Proveedor', monto: 5, estado: 'Pendiente', proveedor_id: PROVEEDOR, prestamo_id: null, ...datos }; recibos.set(r.id, r); return r }
  return { recibos, pagos, txs, mp, fallas, sesion, nuevoRecibo }
}
const peticion = (url, init) => ({ method: init.method, url, headers: { authorization: init.headers.Authorization }, body: init.body })
const respuestaVacia = () => ({ statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(v) { this.cuerpo = v } })
const TARJETA = construirTarjeta({ token: 'tokenSimulado01', installments: 1, payment_method_id: 'visa', payer: { email: 'comprador@example.test' } })

async function reservar(e, recibo) {
  return ejecutarOperacion(e.sesion('gerente'), { accion: 'reservar', reciboId: recibo.id, tarjeta: TARJETA })
}

test('producción simulada autoriza y captura una vez con evidencia live', async () => {
  const e=crearEntorno({produccion:true}), recibo=e.nuevoRecibo()
  const autorizada=await reservar(e,recibo)
  assert.equal(autorizada.transaccion?.fase,'autorizada')
  assert.equal(e.txs.get(autorizada.transaccion.id).entorno,'produccion')
  const captura=await ejecutarOperacion(e.sesion('asistente'),{accion:'capturar',transaccionId:autorizada.transaccion.id})
  assert.equal(captura.transaccion?.fase,'confirmada')
  assert.equal(e.pagos.length,1)
  assert.deepEqual(e.mp.llamadas,['crear','capturar'])
})

test('backend deshabilitado rechaza la reserva sin proveedor ni transacción y el frontend informa bloqueo', async () => {
  const e = crearEntorno({ habilitado: false }), r = e.nuevoRecibo()
  let cuentas = 0
  e.mp.cuenta = async () => { cuentas++; return true }
  const resultado = await reservar(e, r)
  assert.deepEqual(resultado, { tipo: 'error', codigo: 'pagos_directos_deshabilitados' })
  assert.equal(cuentas, 0)
  assert.equal(e.mp.llamadas.length, 0)
  assert.equal(e.txs.size, 0)
})

test('1-4 · el gerente autoriza, el asistente ve la reserva y la captura sin tarjeta; el recibo queda pagado', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  const reserva = await reservar(e, r)
  assert.equal(reserva.tipo, 'resultado')
  assert.equal(reserva.transaccion.fase, 'autorizada')
  assert.equal(reserva.transaccion.ultimos4, '0004')
  assert.equal(r.estado, 'Pendiente', 'una reserva no es un pago')
  const asistente = e.sesion('asistente')
  const lista = await asistente.listar()
  assert.deepEqual(lista.datos.map((t) => t.id), [reserva.transaccion.id])
  assert.equal(accionesPermitidas(lista.datos[0].fase, 'asistente', 'Proveedor').capturar, true)
  const captura = await ejecutarOperacion(asistente, { accion: 'capturar', transaccionId: reserva.transaccion.id })
  assert.equal(captura.tipo, 'resultado')
  assert.equal(captura.transaccion.fase, 'confirmada')
  assert.equal(r.estado, 'Pagado')
  assert.deepEqual(e.pagos.map((p) => [p.recibo_id, p.origen, p.medio]), [[r.id, 'pasarela', 'Mercado Pago']])
  assert.equal((await asistente.listar()).datos.length, 0)
})

test('5 · el gerente cancela una reserva vigente y la obligación queda disponible', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  const { transaccion } = await reservar(e, r)
  const c = await ejecutarOperacion(e.sesion('gerente'), { accion: 'cancelar', transaccionId: transaccion.id })
  assert.equal(c.transaccion.fase, 'cancelada')
  assert.equal(r.estado, 'Pendiente')
  assert.equal(e.pagos.length, 0)
  const otra = await reservar(e, r)
  assert.equal(otra.transaccion.fase, 'autorizada', 'tras cancelar se puede volver a autorizar')
})

test('6 · un rechazo de Mercado Pago se informa y libera la obligación', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  e.fallas.rechazar = true
  const x = await reservar(e, r)
  assert.equal(x.tipo, 'resultado')
  assert.equal(x.transaccion.fase, 'rechazada')
  assert.equal(accionesPermitidas('rechazada', 'gerente', 'Proveedor').reservar, true)
})

test('7 · una reserva vencida no se puede capturar y mantiene el bloqueo', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  e.fallas.antigua = true
  const x = await reservar(e, r)
  assert.equal(x.transaccion.fase, 'vencida')
  const cap = await ejecutarOperacion(e.sesion('asistente'), { accion: 'capturar', transaccionId: x.transaccion.id })
  assert.equal(cap.tipo, 'error')
  assert.equal(cap.codigo, 'operacion_no_disponible')
  assert.equal(e.mp.llamadas.includes('capturar'), false)
  assert.equal((await ejecutarOperacion(e.sesion('gerente'), { accion: 'reservar', reciboId: r.id, tarjeta: TARJETA })).codigo, 'pago_en_proceso')
})

test('8 · resultado incierto: bloqueo y conciliación explícita hasta la confirmación', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  const { transaccion } = await reservar(e, r)
  e.fallas.perderCaptura = true
  const asistente = e.sesion('asistente')
  const cap = await ejecutarOperacion(asistente, { accion: 'capturar', transaccionId: transaccion.id })
  assert.equal(cap.tipo, 'incierto')
  assert.equal(cap.codigo, 'resultado_incierto')
  assert.equal(cap.transaccion.fase, 'incierta')
  assert.equal(r.estado, 'Pendiente', 'sin confirmación no hay pago')
  assert.equal(accionesPermitidas('incierta', 'asistente').capturar, false)
  e.fallas.perderCaptura = false
  const conc = await ejecutarOperacion(asistente, { accion: 'conciliar', transaccionId: transaccion.id })
  assert.equal(conc.transaccion.fase, 'confirmada', 'la confirmación por conciliación también actualiza la deuda')
  assert.equal(r.estado, 'Pagado')
  assert.equal(e.mp.llamadas.filter((x) => x === 'capturar').length, 1, 'no se generó otra captura')
})

test('9 · respuesta perdida en la red: se consulta el estado persistido y no se reintenta', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  const { transaccion } = await reservar(e, r)
  const asistente = e.sesion('asistente', { cortar: (() => { let n = 0; return () => n++ === 0 })() })
  const cap = await ejecutarOperacion(asistente, { accion: 'capturar', transaccionId: transaccion.id })
  assert.equal(cap.tipo, 'incierto')
  assert.equal(cap.codigo, 'sin_respuesta')
  assert.equal(cap.transaccion.fase, 'confirmada', 'el servidor sí completó la captura; se recupera por GET')
  assert.equal(e.mp.llamadas.filter((x) => x === 'capturar').length, 1)
})

test('9b · reserva sin respuesta y sin Payment ID: se recupera por recibo y se concilia por búsqueda', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  e.fallas.perderCreacion = true
  const x = await reservar(e, r)
  assert.equal(x.tipo, 'incierto')
  assert.equal(x.transaccion.fase, 'incierta')
  e.fallas.perderCreacion = false
  const conc = await ejecutarOperacion(e.sesion('gerente'), { accion: 'conciliar', transaccionId: x.transaccion.id })
  assert.equal(conc.transaccion.fase, 'autorizada')
  assert.equal(e.mp.llamadas.filter((y) => y === 'crear').length, 1, 'no se creó otra reserva')
})

test('10 · doble clic en Pagar: una sola captura', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  const { transaccion } = await reservar(e, r)
  const asistente = e.sesion('asistente')
  const [a, b] = await Promise.all([asistente.capturar(transaccion.id), asistente.capturar(transaccion.id)])
  assert.deepEqual([a.ok, b.codigo], [true, 'en_curso'])
  assert.equal(e.mp.llamadas.filter((x) => x === 'capturar').length, 1)
  // Dos sesiones distintas: el backend serializa y la segunda ya no encuentra una reserva autorizada.
  const otra = await e.sesion('asistente').capturar(transaccion.id)
  assert.equal(otra.codigo, 'operacion_no_disponible')
})

test('12 · restricciones por rol en el backend', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  assert.equal((await e.sesion('asistente').reservar(r.id, TARJETA)).codigo, 'rol_invalido')
  const { transaccion } = await reservar(e, r)
  assert.equal((await e.sesion('gerente').capturar(transaccion.id)).codigo, 'rol_invalido')
  assert.equal((await e.sesion('asistente').cancelar(transaccion.id)).codigo, 'rol_invalido')
  assert.equal((await e.sesion('desconocido').listar()).codigo, 'sin_sesion')
  assert.equal(r.estado, 'Pendiente')
})

test('elegibilidad: el backend rechaza préstamos, otros proveedores y obligaciones pagadas', async () => {
  const e = crearEntorno()
  assert.equal((await reservar(e, e.nuevoRecibo({ prestamo_id: 'p1' }))).codigo, 'prestamo_no_admitido')
  assert.equal((await reservar(e, e.nuevoRecibo({ proveedor_id: '22222222-2222-4222-8222-222222222222' }))).codigo, 'proveedor_no_habilitado')
  assert.equal((await reservar(e, e.nuevoRecibo({ estado: 'Pagado' }))).codigo, 'obligacion_no_disponible')
  assert.equal(e.mp.llamadas.length, 0)
})

test('13 · el estado persiste: otra sesión lo consulta por ID y por recibo', async () => {
  const e = crearEntorno(), r = e.nuevoRecibo()
  const { transaccion } = await reservar(e, r)
  const nueva = e.sesion('asistente')
  assert.equal((await nueva.consultar(transaccion.id)).datos.fase, 'autorizada')
  assert.equal((await nueva.porRecibo(r.id)).datos[0].id, transaccion.id)
})
