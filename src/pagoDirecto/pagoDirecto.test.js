import test from 'node:test'
import assert from 'node:assert/strict'
import { accionesPermitidas, bloqueaPagoManual, construirTarjeta, faseEfectiva, mensajeError, transaccionDirecta, estadoBotonPago } from './fases.js'
import { crearServicioPagoDirecto } from './servicio.js'
import { ejecutarOperacion, leerConfigDirecto, obligacionesElegibles, buscarObligaciones, reservaSinCobro } from './operar.js'

const ID = '00000000-0000-4000-8000-000000000001'
const json = (status, cuerpo) => ({ ok: status >= 200 && status < 300, status, json: async () => cuerpo })
function servicioCon(respuestas, { token = 'sesion' } = {}) {
  const llamadas = []
  const buscar = async (url, op) => { llamadas.push({ url, ...op, cuerpo: op.body ? JSON.parse(op.body) : undefined }); const r = respuestas.shift(); if (r instanceof Error) throw r; return typeof r === 'function' ? r() : r }
  return { servicio: crearServicioPagoDirecto({ obtenerToken: async () => token, buscar }), llamadas }
}

test('fase efectiva: una reserva autorizada con límite vencido se muestra vencida', () => {
  assert.equal(faseEfectiva({ directo_fase: 'autorizada', vence_en: '2026-01-01T00:00:00Z' }, Date.parse('2026-01-02T00:00:00Z')), 'vencida')
  assert.equal(faseEfectiva({ fase: 'autorizada', vence_en: '2026-01-03T00:00:00Z' }, Date.parse('2026-01-02T00:00:00Z')), 'autorizada')
  assert.equal(faseEfectiva({ fase: 'incierta' }), 'incierta')
  assert.equal(faseEfectiva({ fase: 'autorizada', venceEn: '2026-01-01T00:00:00Z' }, Date.parse('2026-01-02T00:00:00Z')), 'vencida')
})

test('botón de pago directo solo para asistente y proveedor elegible, según reserva vigente', () => {
  const recibo = { tipo: 'Proveedor', proveedorId: 'rios', estado: 'Pendiente' }
  const evaluar = (cambios = {}) => estadoBotonPago({ recibo, perfil: 'asistente', habilitado: true, proveedorId: 'rios', ...cambios })
  assert.deepEqual(evaluar(), { mostrar: true, habilitado: false, motivo: 'Solicita al gerente que autorice una reserva antes de pagar.' })
  assert.equal(evaluar({ fase: 'autorizada' }).habilitado, true)
  assert.equal(evaluar({ fase: 'vencida' }).habilitado, false)
  assert.equal(evaluar({ fase: 'incierta' }).habilitado, false)
  assert.equal(evaluar({ fase: 'autorizada', ocupado: true }).habilitado, false)
  assert.match(evaluar({ recibo: { ...recibo, transaccion: { estado: 'Procesando' } } }).motivo, /operación en curso/)
  assert.equal(evaluar({ habilitado: false }).mostrar, false)
  assert.equal(evaluar({ perfil: 'gerente' }).mostrar, false)
  assert.equal(evaluar({ recibo: { ...recibo, proveedorId: 'otro' } }).mostrar, false)
  assert.equal(evaluar({ recibo: { ...recibo, tipo: 'Servicio' } }).mostrar, false)
})

test('acciones por rol y fase: el asistente captura, el gerente cancela, ambos concilian', () => {
  assert.deepEqual(accionesPermitidas('autorizada', 'asistente', 'Proveedor'), { capturar: true, cancelar: false, conciliar: false, reservar: false })
  assert.deepEqual(accionesPermitidas('autorizada', 'gerente'), { capturar: false, cancelar: true, conciliar: false, reservar: false })
  for (const fase of ['incierta', 'vencida', 'autorizando', 'capturando', 'cancelando']) {
    assert.equal(accionesPermitidas(fase, 'asistente').capturar, false, fase)
    assert.equal(accionesPermitidas(fase, 'gerente').cancelar, fase === 'vencida', fase)
    assert.equal(accionesPermitidas(fase, 'gerente').conciliar, true, fase)
    assert.equal(bloqueaPagoManual(fase), true, fase)
  }
  for (const fase of ['confirmada', 'cancelada', 'rechazada', 'vencida_confirmada']) {
    assert.equal(bloqueaPagoManual(fase), false, fase)
    assert.equal(accionesPermitidas(fase, 'asistente').conciliar, false, fase)
  }
  assert.equal(accionesPermitidas('cancelada', 'gerente', 'Proveedor').reservar, true)
  assert.equal(accionesPermitidas(undefined, 'asistente').reservar, false)
  assert.equal(accionesPermitidas('autorizada', 'otro').conciliar, false)
})

test('solo se reconoce como directa la transacción abierta de mercadopago_directo', () => {
  assert.equal(transaccionDirecta({ transaccion: { pasarela: 'otra', directo_fase: 'autorizada' } }), null)
  const t = transaccionDirecta({ transaccion: { id: ID, recibo_id: 'R1', pasarela: 'mercadopago_directo', directo_fase: 'autorizada', monto: '5.00', vence_en: '2999-01-01T00:00:00Z', tarjeta_ultimos4: '0004' } })
  assert.deepEqual({ fase: t.fase, monto: t.monto, ultimos4: t.ultimos4, reciboId: t.reciboId }, { fase: 'autorizada', monto: 5, ultimos4: '0004', reciboId: 'R1' })
})

test('la tarjeta enviada contiene solo los campos permitidos por el contrato', () => {
  const brick = { token: 'tok_ABC-1', installments: 1, payment_method_id: 'visa', issuer_id: '12345', transaction_amount: 999, card_number: '4111', security_code: '123', payer: { email: 'c@example.test', identification: { type: 'DNI', number: '12345678' }, extra: 1 } }
  assert.deepEqual(construirTarjeta(brick), { token: 'tok_ABC-1', installments: 1, payment_method_id: 'visa', issuer_id: '12345', payer: { email: 'c@example.test', identification: { type: 'DNI', number: '12345678' } } })
  assert.deepEqual(construirTarjeta({ ...brick, issuer_id: undefined, payer: { email: 'c@example.test', identification: { type: '', number: '' } } }), { token: 'tok_ABC-1', installments: 1, payment_method_id: 'visa', payer: { email: 'c@example.test' } })
  assert.equal(construirTarjeta({ ...brick, installments: 3 }), null, 'una sola cuota')
  assert.equal(construirTarjeta({ ...brick, token: '' }), null)
  assert.equal(construirTarjeta({ ...brick, payer: { email: 'sin-arroba' } }), null)
  assert.equal(construirTarjeta(null), null)
})

test('configuración pública: solo desarrollo local con Public Key TEST- y UUID de proveedor', () => {
  assert.equal(leerConfigDirecto({}).ok, false)
  const env = { DEV: true, VITE_MP_RIOS_SANDBOX_PUBLIC_KEY: 'TEST-abc', VITE_MP_RIOS_PROVEEDOR_ID: '11111111-1111-4111-8111-111111111111' }
  assert.equal(leerConfigDirecto(env, 'localhost').ok, true)
  assert.equal(leerConfigDirecto(env, '127.0.0.1').ok, true)
  assert.equal(leerConfigDirecto(env, 'produccion.example').ok, false)
  assert.equal(leerConfigDirecto({ ...env, DEV: false }, 'localhost').ok, false)
  assert.equal(leerConfigDirecto({ ...env, VITE_MP_RIOS_SANDBOX_PUBLIC_KEY: 'APP_USR-123' }, 'localhost').ok, false)
  const prod={VITE_DIRECT_PAYMENTS_MODE:'produccion',VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY:'APP_USR-falsa',VITE_MP_RIOS_PROVEEDOR_ID:env.VITE_MP_RIOS_PROVEEDOR_ID}
  assert.equal(leerConfigDirecto(prod,'sistemapagos-castillo.vercel.app','https:').ok,true)
  assert.equal(leerConfigDirecto(prod,'otro.vercel.app','https:').ok,false)
  assert.equal(leerConfigDirecto(prod,'sistemapagos-castillo.vercel.app','http:').ok,false)
})

test('bloqueo explícito del backend no se confunde con resultado incierto', async () => {
  const { servicio, llamadas } = servicioCon([json(503, { ok: false, codigo: 'pagos_directos_deshabilitados' })])
  const r = await ejecutarOperacion(servicio, { accion: 'capturar', transaccionId: ID })
  assert.deepEqual(r, { tipo: 'error', codigo: 'pagos_directos_deshabilitados' })
  assert.equal(llamadas.length, 1)
  assert.match(mensajeError(r.codigo), /deshabilitados/)
})

test('obligaciones elegibles: proveedor habilitado, pendientes, sin préstamo, pago ni transacción', () => {
  const P = 'p-rios'
  const base = { tipo: 'Proveedor', estado: 'Pendiente', proveedorId: P, monto: 5, fechaLimite: '2026-12-20', prestamoId: null, pago: null, transaccion: null }
  const recibos = [
    { ...base, id: 'ok' },
    { ...base, id: 'servicio', tipo: 'Servicio' },
    { ...base, id: 'impuesto', tipo: 'Impuesto' },
    { ...base, id: 'prestamo-categoria', tipo: 'Préstamo' },
    { ...base, id: 'sin-categoria', tipo: null },
    { ...base, id: 'pagado', estado: 'Pagado' },
    { ...base, id: 'prestamo', prestamoId: 'x' },
    { ...base, id: 'otro', proveedorId: 'otro' },
    { ...base, id: 'bloqueado', transaccion: { estado: 'Procesando' } },
    { ...base, id: 'antes', fechaLimite: '2026-12-01' },
  ]
  assert.deepEqual(obligacionesElegibles(recibos, P).map((r) => r.id), ['antes', 'ok'])
  assert.deepEqual(obligacionesElegibles(recibos, null), [])
})

test('búsqueda de autorizaciones encuentra proveedor, código o concepto sin distinguir mayúsculas', () => {
  const recibos = [{ id: 'a', proveedorId: '1', empresa: 'Rios', codigo: 'FAC-22', concepto: 'Materiales' }, { id: 'b', proveedorId: '2', empresa: 'Otro', codigo: 'B-1' }]
  const nombre = (id, respaldo) => id === '1' ? 'Ríos Sandbox' : respaldo
  for (const consulta of ['RÍOS', 'fac-22', 'materiales']) assert.deepEqual(buscarObligaciones(recibos, consulta, nombre).map((r) => r.id), ['a'])
  assert.equal(buscarObligaciones(recibos, 'sin coincidencia', nombre).length, 0)
})

test('una reserva incierta solo se libera al verificar un desenlace sin cobro', () => {
  for (const fase of ['cancelada', 'rechazada', 'vencida_confirmada']) assert.equal(reservaSinCobro(fase), true)
  for (const fase of ['autorizada', 'incierta', 'confirmada', 'vencida', undefined]) assert.equal(reservaSinCobro(fase), false)
})

test('las operaciones históricas no elegibles conservan conciliación y cancelación pero no captura', () => {
  for (const tipo of ['Servicio', 'Impuesto', 'Préstamo', null]) {
    assert.equal(accionesPermitidas('autorizada', 'asistente', tipo).capturar, false)
    assert.equal(accionesPermitidas('autorizada', 'gerente', tipo).cancelar, true)
    assert.equal(accionesPermitidas('incierta', 'asistente', tipo).conciliar, true)
    assert.equal(accionesPermitidas('cancelada', 'gerente', tipo).reservar, false)
  }
  assert.equal(accionesPermitidas('autorizada', 'asistente', 'Proveedor').capturar, true)
})

test('captura: envía solo accion y transaccionId con Bearer y no confunde 200 con pago', async () => {
  const { servicio, llamadas } = servicioCon([json(200, { ok: true, datos: { id: ID, fase: 'incierta' } })])
  const r = await servicio.capturar(ID)
  assert.equal(r.ok, true)
  assert.equal(r.datos.fase, 'incierta')
  assert.deepEqual(llamadas[0].cuerpo, { accion: 'capturar', transaccionId: ID })
  assert.equal(llamadas[0].method, 'POST')
  assert.equal(llamadas[0].headers.Authorization, 'Bearer sesion')
  assert.equal(llamadas[0].url, '/api/pago-directo')
})

test('sin sesión no se llama al servidor', async () => {
  const { servicio, llamadas } = servicioCon([], { token: null })
  assert.equal((await servicio.capturar(ID)).codigo, 'sin_sesion')
  assert.equal(llamadas.length, 0)
})

test('un doble clic genera una sola solicitud', async () => {
  let soltar
  const { servicio, llamadas } = servicioCon([() => new Promise((ok) => { soltar = () => ok(json(200, { ok: true, datos: { id: ID, fase: 'confirmada' } })) })])
  const primera = servicio.capturar(ID)
  const segunda = await servicio.capturar(ID)
  assert.equal(segunda.codigo, 'en_curso')
  await new Promise((r) => setImmediate(r))
  soltar()
  assert.equal((await primera).ok, true)
  assert.equal(llamadas.length, 1)
})

test('errores HTTP conservan el código del contrato y marcan la incertidumbre', async () => {
  const { servicio } = servicioCon([json(409, { ok: false, codigo: 'operacion_no_disponible' }), json(503, { ok: false, codigo: 'resultado_incierto' }), new TypeError('red'), json(502, null), json(403, { ok: false, codigo: 'rol_invalido' })])
  assert.deepEqual(await servicio.capturar(ID), { ok: false, codigo: 'operacion_no_disponible', http: 409, incierto: false })
  assert.equal((await servicio.capturar(ID)).incierto, true)
  assert.deepEqual(await servicio.capturar(ID), { ok: false, codigo: 'sin_respuesta', http: 0, incierto: true })
  assert.equal((await servicio.cancelar(ID)).incierto, true)
  assert.equal((await servicio.cancelar(ID)).codigo, 'rol_invalido')
  assert.match(mensajeError('rol_invalido'), /rol/)
})

test('respuesta perdida: se recupera el estado persistido sin repetir la mutación', async () => {
  const { servicio, llamadas } = servicioCon([new TypeError('red'), json(200, { ok: true, datos: { id: ID, recibo_id: 'R1', fase: 'capturando', monto: 5 } })])
  const r = await ejecutarOperacion(servicio, { accion: 'capturar', transaccionId: ID })
  assert.equal(r.tipo, 'incierto')
  assert.equal(r.transaccion.fase, 'capturando')
  assert.deepEqual(llamadas.map((l) => l.method), ['POST', 'GET'])
  assert.equal(llamadas[1].url, `/api/pago-directo?id=${ID}`)
})

test('reserva perdida: se consulta por recibo, no se crea otra reserva', async () => {
  const { servicio, llamadas } = servicioCon([json(503, { ok: false, codigo: 'resultado_incierto' }), json(200, { ok: true, datos: [{ id: ID, recibo_id: 'R1', fase: 'incierta', monto: 5 }] })])
  const r = await ejecutarOperacion(servicio, { accion: 'reservar', reciboId: 'R1', tarjeta: { token: 't', installments: 1, payment_method_id: 'visa', payer: { email: 'a@b.c' } } })
  assert.equal(r.tipo, 'incierto')
  assert.equal(r.transaccion.fase, 'incierta')
  assert.deepEqual(llamadas.map((l) => l.method), ['POST', 'GET'])
  assert.equal(llamadas[1].url, '/api/pago-directo?reciboId=R1')
})

test('identificadores inválidos no llegan al servidor', async () => {
  const { servicio, llamadas } = servicioCon([])
  assert.equal((await servicio.capturar('no-uuid')).codigo, 'solicitud_invalida')
  assert.equal((await servicio.consultar('1')).codigo, 'solicitud_invalida')
  assert.equal((await servicio.reservar('', {})).codigo, 'solicitud_invalida')
  assert.equal(llamadas.length, 0)
})

test('el asistente solicita sin tarjeta y el gerente confirma expresamente el cobro', async () => {
  const { servicio, llamadas } = servicioCon([json(200,{ok:true}),json(200,{ok:true})])
  await servicio.solicitarAutorizacion('R1')
  await servicio.pagarSolicitud(ID, {token:'token'})
  const cuerpos=llamadas.map((x)=>x.cuerpo)
  assert.deepEqual(cuerpos[0],{accion:'solicitar',reciboId:'R1'})
  assert.deepEqual(cuerpos[1],{accion:'pagar_solicitud',transaccionId:ID,tarjeta:{token:'token'},consentimiento:true})
})
