import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import { clasificarErrorSmtp, datosReporte, enmascarar, enviarReporte, fechaLima, mesAnterior, pdfReporte, periodoAutomatico } from './reporte.js'

describe('periodo del reporte (America/Lima)', () => {
  test('el día 1 en Lima reporta el mes anterior, aunque en UTC ya sea otro día', () => {
    // 00:30 del 1 de marzo en Lima = 05:30 UTC
    assert.deepEqual(periodoAutomatico(new Date('2027-03-01T05:30:00Z')), { hoy: '2027-03-01', dia: 1, mes: '2027-02', enVentana: true })
    // 23:59 del 28 de febrero en Lima = 04:59 UTC del 1 de marzo: todavía no es día 1 en Lima
    assert.deepEqual(periodoAutomatico(new Date('2027-03-01T04:59:00Z')), { hoy: '2027-02-28', dia: 28, mes: '2027-01', enVentana: false })
  })
  test('cambio de año: enero reporta diciembre del año anterior', () => {
    assert.equal(periodoAutomatico(new Date('2027-01-01T10:00:00Z')).mes, '2026-12')
    assert.equal(mesAnterior('2027-01-15'), '2026-12')
    assert.equal(mesAnterior('2026-12-01'), '2026-11')
  })
  test('límites de mes: el cron (10:00 UTC) cae en los días 1 a 3 de Lima; el día 4 queda fuera de la ventana', () => {
    for (const d of ['01', '02', '03']) assert.equal(periodoAutomatico(new Date(`2028-03-${d}T10:00:00Z`)).enVentana, true)
    assert.equal(periodoAutomatico(new Date('2028-03-04T10:00:00Z')).enVentana, false)
    assert.equal(fechaLima(new Date('2028-02-29T23:00:00Z')), '2028-02-29') // bisiesto
    assert.equal(mesAnterior('2028-03-01'), '2028-02')
  })
})

const recibo = (id, extra = {}) => ({ id, tipo: 'Servicio', empresa: `Empresa ${id}`, codigo: id, fecha_limite: '2026-11-10', monto: '100.00', estado: 'Pagado', ...extra })
const pago = (id, recibo_id, extra = {}) => ({ id, recibo_id, monto: '100.00', interes: '0', fecha: '2026-11-05', medio: 'Yape', origen: 'manual', anulado_en: null, ...extra })

describe('datos del reporte', () => {
  const filas = {
    recibos: [
      recibo('r1', { monto: '0.10' }), recibo('r2', { monto: '0.20' }), recibo('r3'), recibo('r4'), recibo('r5', { cancelado_en: '2026-11-20T00:00:00Z' }),
      recibo('r6', { estado: 'Pendiente' }), recibo('r7', { fecha_limite: '2026-10-31' }),
    ],
    pagos: [
      pago('p1', 'r1', { monto: '0.10' }),
      pago('p2', 'r2', { monto: '0.20' }),
      // r3: pago anulado y sustituido por una corrección con otra fecha del mismo mes
      pago('p3a', 'r3', { anulado_en: '2026-11-06T00:00:00Z', fecha: '2026-11-04' }),
      pago('p3b', 'r3', { fecha: '2026-11-06', monto: '105.50', interes: '5.50' }),
      // r4: pasarela no aprobada → no cuenta
      pago('p4', 'r4', { origen: 'pasarela', transaccion_id: 't4' }),
      pago('p5', 'r5'),
      // r7 vence en octubre pero se pagó en noviembre: cuenta por fecha efectiva
      pago('p7', 'r7', { fecha: '2026-11-30' }),
    ],
    transacciones: [{ id: 't4', recibo_id: 'r4', estado: 'incierta' }],
  }
  const d = datosReporte({ ...filas, mes: '2026-11' })
  test('incluye solo pagos vigentes y confirmados; excluye anulados, sustituidos, pasarela no aprobada y canceladas', () => {
    assert.deepEqual(d.pagos.map((r) => r.id).sort(), ['r1', 'r2', 'r3', 'r7'])
    assert.equal(d.pagos.find((r) => r.id === 'r3').pago.id, 'p3b')
  })
  test('totales exactos en céntimos', () => {
    assert.equal(d.totalPagadoCentimos, 10 + 20 + 10550 + 10000)
    assert.equal(d.totalPagado, 205.8)
  })
  test('un pago de pasarela aprobado sí cuenta', () => {
    const otro = datosReporte({ ...filas, transacciones: [{ id: 't4', recibo_id: 'r4', estado: 'aprobada' }], mes: '2026-11' })
    assert.ok(otro.pagos.some((r) => r.id === 'r4'))
  })
  test('el PDF conserva el diseño aprobado y contiene periodo, totales y pagos', () => {
    const pdf = pdfReporte(d, { mes: '2026-11', hoy: '2026-12-01' }).toString('latin1')
    assert.match(pdf, /^%PDF-1\.4/)
    assert.match(pdf, /Noviembre de 2026/)
    assert.doesNotMatch(pdf, /Per\\355odo parcial/)
    assert.match(pdf, /PAGOS EFECTIVOS/)
    assert.match(pdf, /S\/ 205\.80/)
    assert.match(pdf, /S\/ 105\.50/)
    assert.match(pdf, /PAGOS EFECTUADOS/)
    assert.match(pdf, /Reporte enviado por correo/)
    assert.match(pdf, /0\.031 0\.40 0\.96 rg 0 790 595 52 re f/) // banda de marca
    assert.match(pdf, /P\\341gina 1 de 1/)
  })
})

test('enmascarar no expone el correo completo', () => {
  assert.equal(enmascarar('gerente.castillo@empresa.pe'), 'ge***@empresa.pe')
})

test('clasificación de errores SMTP: rechazo explícito = fallido; resultado desconocido = incierto', () => {
  assert.deepEqual(clasificarErrorSmtp({ code: 'EAUTH', responseCode: 535 }), { estado: 'fallido', codigo: 'smtp_535' })
  assert.deepEqual(clasificarErrorSmtp({ code: 'ECONNECTION' }), { estado: 'fallido', codigo: 'econnection' })
  assert.deepEqual(clasificarErrorSmtp({ code: 'ETIMEDOUT' }), { estado: 'incierto', codigo: 'etimedout' })
  assert.deepEqual(clasificarErrorSmtp(new Error('x')), { estado: 'incierto', codigo: 'smtp_desconocido' })
})

// ── Flujo con repositorio en memoria ─────────────────────────────────────────
function repoMemoria({ correo = 'gerente@empresa.pe', fallarReserva, fallarFinalizar = 0, fallarInicio = false } = {}) {
  const registro = []
  const repo = {
    registro,
    async reservar(p) {
      if (fallarReserva) { const e = new Error(fallarReserva); e.codigo = fallarReserva; throw e }
      const fila = { id: `id${registro.length + 1}`, intento: 1, estado: 'procesando', smtp: false, ...p }
      registro.push(fila); return fila
    },
    async marcarInicioSmtp(id) { if (fallarInicio) throw new Error('reserva_perdida'); registro.find((f) => f.id === id).smtp = true },
    async finalizar(id, r) {
      if (fallarFinalizar > 0) { fallarFinalizar--; throw new Error('red') }
      Object.assign(registro.find((f) => f.id === id), r)
    },
    async leerDatos() { return { recibos: [recibo('r1')], pagos: [pago('p1', 'r1')], transacciones: [] } },
    async leerDestinatario() { return correo },
  }
  return repo
}
const transporte = (fn) => { const t = { mensajes: [], async sendMail(m) { t.mensajes.push(m); return fn(m) } }; return t }
const aceptado = (m) => ({ accepted: [m.to], rejected: [], messageId: '<x@y>', response: '250 2.0.0 OK secreto-del-proveedor' })
const base = { remitente: 'emisor@gmail.com', mes: '2026-11', origen: 'automatico', ahora: new Date('2026-12-01T10:00:00Z') }

describe('flujo de envío', () => {
  test('envío aceptado: registra enviado con destinatario enmascarado, sin la respuesta SMTP completa', async () => {
    const repo = repoMemoria(); const t = transporte(aceptado)
    const r = await enviarReporte({ ...base, repo, transporte: t })
    assert.equal(r.estado, 'enviado')
    assert.equal(t.mensajes.length, 1)
    assert.equal(t.mensajes[0].to, 'gerente@empresa.pe')
    assert.match(t.mensajes[0].subject, /Noviembre de 2026/)
    assert.equal(t.mensajes[0].attachments[0].contentType, 'application/pdf')
    const fila = repo.registro[0]
    assert.deepEqual([fila.estado, fila.smtp, fila.destinatario, fila.pagos, fila.total, fila.mensajeId], ['enviado', true, 'ge***@empresa.pe', 1, 100, '<x@y>'])
    assert.ok(!JSON.stringify(repo.registro).includes('secreto-del-proveedor'))
  })
  test('sin destinatario configurado (o inválido) no envía y registra el motivo; REPORT_TO no se usa', async () => {
    for (const correo of [null, '', 'no-es-correo']) {
      const repo = repoMemoria({ correo }); const t = transporte(aceptado)
      const r = await enviarReporte({ ...base, repo, transporte: t })
      assert.equal(r.estado, 'sin_destinatario')
      assert.equal(t.mensajes.length, 0)
      assert.equal(repo.registro[0].estado, 'sin_destinatario')
    }
  })
  test('error SMTP de autenticación → fallido (se puede reintentar); tiempo agotado → incierto', async () => {
    let repo = repoMemoria()
    let r = await enviarReporte({ ...base, repo, transporte: transporte(() => { throw Object.assign(new Error('Invalid login: 535 detalles'), { code: 'EAUTH', responseCode: 535 }) }) })
    assert.deepEqual([r.estado, repo.registro[0].estado, repo.registro[0].error], ['fallido', 'fallido', 'smtp_535'])
    repo = repoMemoria()
    r = await enviarReporte({ ...base, repo, transporte: transporte(() => { throw Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' }) }) })
    assert.deepEqual([r.estado, repo.registro[0].estado], ['incierto', 'incierto'])
  })
  test('el proveedor no acepta al destinatario → fallido, nunca enviado', async () => {
    const repo = repoMemoria()
    const r = await enviarReporte({ ...base, repo, transporte: transporte((m) => ({ accepted: [], rejected: [m.to] })) })
    assert.equal(r.estado, 'fallido')
    assert.equal(repo.registro[0].estado, 'fallido')
  })
  test('SMTP acepta pero falla el registro en Supabase: se informa incierto (registro_pendiente), no un falso éxito', async () => {
    const repo = repoMemoria({ fallarFinalizar: 5 })
    const r = await enviarReporte({ ...base, repo, transporte: transporte(aceptado) })
    assert.deepEqual([r.estado, r.codigo], ['incierto', 'registro_pendiente'])
    assert.equal(repo.registro[0].estado, 'procesando') // la reserva vencida quedará 'incierto' en la base (smtp ya iniciado)
    assert.equal(repo.registro[0].smtp, true)
  })
  test('un fallo transitorio al registrar se reintenta', async () => {
    const repo = repoMemoria({ fallarFinalizar: 1 })
    const r = await enviarReporte({ ...base, repo, transporte: transporte(aceptado) })
    assert.equal(r.estado, 'enviado')
    assert.equal(repo.registro[0].estado, 'enviado')
  })
  test('reserva rechazada (ya registrado / límite) no envía nada', async () => {
    for (const [codigo, estado] of [['ya_registrado', 'omitido'], ['limite_envios', 'rechazado'], ['solo_gerente', 'rechazado']]) {
      const t = transporte(aceptado)
      const r = await enviarReporte({ ...base, repo: repoMemoria({ fallarReserva: codigo }), transporte: t })
      assert.deepEqual([r.estado, r.codigo], [estado, codigo])
      assert.equal(t.mensajes.length, 0)
    }
  })
  test('si la reserva se perdió antes de SMTP, no se envía', async () => {
    const t = transporte(aceptado)
    const r = await enviarReporte({ ...base, repo: repoMemoria({ fallarInicio: true }), transporte: t })
    assert.equal(r.estado, 'fallido')
    assert.equal(t.mensajes.length, 0)
  })
})
