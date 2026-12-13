import test, { describe } from 'node:test'
import assert from 'node:assert/strict'
import {
  armarAvisos, cargaAviso, clasificarErrorPush, endpointValido, enviarAvisosDelDia, enviarConReintento, fechaLima,
  horaLima, hostPushPermitido, ttlHastaFinDelDia, validarSuscripcion,
} from './push.js'

// Claves con la forma real: P-256 sin comprimir (65 bytes, 0x04 inicial) y secreto de 16 bytes
const P256 = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url')
const AUTH = Buffer.alloc(16, 9).toString('base64url')
const sus = (endpoint, keys = { p256dh: P256, auth: AUTH }) => ({ endpoint, expirationTime: null, keys })

describe('validación de suscripciones (evita solicitudes arbitrarias desde el servidor)', () => {
  test('acepta los servicios push de Chrome, Edge, Firefox y Safari', () => {
    for (const e of ['https://fcm.googleapis.com/fcm/send/abc:APA91b', 'https://wns2-bl2p.notify.windows.com/w/?token=BQY%2b',
      'https://updates.push.services.mozilla.com/wpush/v2/gAAA', 'https://web.push.apple.com/QK2f']) {
      const r = validarSuscripcion(sus(e))
      assert.ok(r.ok, e); assert.equal(r.endpoint, e)
    }
  })
  test('rechaza hosts arbitrarios, http, puertos, credenciales e IP', () => {
    for (const e of ['https://evil.example.com/x', 'http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:8443/x',
      'https://user:pw@fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://fcm.googleapis.com.evil.com/x',
      'https://169.254.169.254/latest', 'https://localhost/x', `https://fcm.googleapis.com/${'a'.repeat(1100)}`, 'nada', 42]) {
      assert.equal(validarSuscripcion(sus(e)).ok, false, String(e).slice(0, 60))
    }
    assert.equal(validarSuscripcion(sus('https://evil.example.com/x')).codigo, 'servicio_no_admitido')
    assert.equal(hostPushPermitido('x.notify.windows.com.evil.com'), false)
  })
  test('rechaza claves con formato o longitud incorrectos', () => {
    const e = 'https://fcm.googleapis.com/fcm/send/abc'
    for (const keys of [{}, { p256dh: P256 }, { p256dh: 'x', auth: AUTH }, { p256dh: P256, auth: 'corta' },
      { p256dh: Buffer.alloc(65, 4).toString('base64url').replace(/^./, 'A'), auth: AUTH }, { p256dh: P256 + '!', auth: AUTH }]) {
      assert.equal(validarSuscripcion(sus(e, keys)).ok, false, JSON.stringify(keys))
    }
    assert.equal(validarSuscripcion(null).ok, false)
  })
  test('endpoint para consultar o quitar: mismo criterio', () => {
    assert.ok(endpointValido('https://fcm.googleapis.com/fcm/send/abc'))
    assert.ok(!endpointValido('https://otro.example.com/abc'))
    assert.ok(!endpointValido(undefined))
  })
})

describe('fecha, hora y vigencia en Lima', () => {
  test('la fecha y la hora son las de Lima aunque el servidor esté en UTC', () => {
    assert.equal(fechaLima(new Date('2026-12-11T04:30:00Z')), '2026-12-10')   // 23:30 del 10 en Lima
    assert.equal(horaLima(new Date('2026-12-10T14:05:00Z')), 9)
    assert.equal(horaLima(new Date('2026-12-11T04:59:00Z')), 23)
  })
  test('el aviso caduca al terminar el día en Lima (un "vence hoy" no llega mañana)', () => {
    assert.equal(ttlHastaFinDelDia(new Date('2026-12-10T14:00:00Z')), 15 * 3600 - 1)
    assert.equal(ttlHastaFinDelDia(new Date('2026-12-11T04:59:50Z')), 60, 'mínimo 60 s')
  })
})

describe('contenido de las notificaciones', () => {
  test('sin importes, empresas ni datos del pago; enlaza a la obligación o a Deudas', () => {
    const a = cargaAviso({ evento: 'vence_hoy', reciboId: 'r_1', fecha: '2026-12-10' })
    assert.deepEqual([a.titulo, a.url, a.tag], ['Vence hoy', '/recibos/r_1', 'vence-2026-12-10-r_1'])
    const b = cargaAviso({ evento: 'vence_hoy_resumen', cantidad: 5, fecha: '2026-12-10' })
    assert.deepEqual([b.url, b.texto], ['/deudas', '5 obligaciones vencen hoy. Toca para revisarlas.'])
    for (const c of [a, b]) assert.doesNotMatch(JSON.stringify(c), /S\/ ?\d|\d+\.\d{2}|[Mm]onto|[Ee]mpresa/)
  })
  test('conserva cada obligación por dispositivo para reservarla antes de agrupar', () => {
    const fila = (s, r) => ({ suscripcion_id: s, usuario_id: `u_${s}`, endpoint: `https://fcm.googleapis.com/${s}`, p256dh: P256, auth: AUTH, recibo_id: r })
    const d = armarAvisos([fila('s1', 'r1'), fila('s1', 'r2'), fila('s2', 'r1'), fila('s2', 'r2'), fila('s2', 'r3'), fila('s2', 'r4')], '2026-12-10')
    assert.equal(d.length, 2)
    assert.deepEqual(d[0].avisos.map((x) => [x.evento, x.reciboId]), [['vence_hoy', 'r1'], ['vence_hoy', 'r2']])
    assert.deepEqual(d[1].avisos.map((x) => [x.evento, x.reciboId]), ['r1', 'r2', 'r3', 'r4'].map(id => ['vence_hoy', id]))
    assert.deepEqual(d[0].suscripcion.keys, { p256dh: P256, auth: AUTH })
  })
})

describe('errores del servicio push', () => {
  test('404/410 → suscripción expirada; 401/403 → claves VAPID; 429/5xx → reintento; corte → incierto', () => {
    assert.deepEqual(clasificarErrorPush({ statusCode: 410 }), { estado: 'expirada', codigo: 'push_410', reintentar: false })
    assert.deepEqual(clasificarErrorPush({ statusCode: 404 }).estado, 'expirada')
    assert.deepEqual(clasificarErrorPush({ statusCode: 403 }), { estado: 'fallido', codigo: 'vapid_rechazada', reintentar: false })
    assert.equal(clasificarErrorPush({ statusCode: 429 }).reintentar, true)
    assert.equal(clasificarErrorPush({ statusCode: 503 }).reintentar, true)
    assert.equal(clasificarErrorPush({ statusCode: 413 }).reintentar, false)
    assert.deepEqual(clasificarErrorPush({ code: 'ENOTFOUND' }), { estado: 'fallido', codigo: 'enotfound', reintentar: true })
    assert.equal(clasificarErrorPush(new Error('Socket timeout')).estado, 'incierto')
  })
  test('reintenta una sola vez los errores transitorios', async () => {
    let n = 0
    const emisor = { async enviar() { n++; if (n === 1) throw { statusCode: 503 } } }
    assert.deepEqual(await enviarConReintento(emisor, {}, {}, {}, { pausa: 0 }), { estado: 'enviado', codigo: null })
    n = 0
    const siempre = { async enviar() { n++; throw { statusCode: 500 } } }
    assert.deepEqual(await enviarConReintento(siempre, {}, {}, {}, { pausa: 0 }), { estado: 'fallido', codigo: 'push_500' })
    assert.equal(n, 2)
  })
})

describe('envío diario', () => {
  const AHORA = new Date('2026-12-10T14:10:00Z')   // 09:10 en Lima
  function repoFalso({ activas = true, filas = [], reservas = {} } = {}) {
    const llamadas = { reservas: [], finales: [] }
    return {
      llamadas,
      async notificacionesActivas() { return activas },
      async avisosDelDia(fecha) { llamadas.fecha = fecha; return filas },
      async reservarCron(suscripcionId, usuarioId, fecha, recibos) {
        const reciboId = recibos[0]
        llamadas.reservas.push({ suscripcionId, usuarioId, fecha, reciboId })
        const resultado = reservas[`${suscripcionId}:${reciboId}`]
        return resultado?.reservado === false ? { grupo: null, reservados: [] } : { grupo: `e_${llamadas.reservas.length}`, reservados: recibos }
      },
      async finalizarLote(id, usuario, estado, codigo) { llamadas.finales.push([id, estado, codigo]) },
    }
  }
  const fila = (s, r) => ({ suscripcion_id: s, usuario_id: 'u1', endpoint: `https://fcm.googleapis.com/${s}`, p256dh: P256, auth: AUTH, recibo_id: r })

  test('antes de la hora fija, de noche o con avisos desactivados no envía nada', async () => {
    const emisor = { async enviar() { throw new Error('no debía enviar') } }
    for (const [ahora, codigo] of [['2026-12-10T13:59:00Z', 'antes_de_hora'], ['2026-12-11T03:00:00Z', 'fuera_de_horario']]) {
      const r = await enviarAvisosDelDia({ repo: repoFalso({ filas: [fila('s1', 'r1')] }), emisor, ahora: new Date(ahora) })
      assert.deepEqual([r.estado, r.codigo], ['omitido', codigo])
    }
    const r = await enviarAvisosDelDia({ repo: repoFalso({ activas: false, filas: [fila('s1', 'r1')] }), emisor, ahora: AHORA })
    assert.equal(r.codigo, 'avisos_desactivados')
  })

  test('consulta la fecha de Lima, reserva cada aviso, envía y registra el resultado', async () => {
    const repo = repoFalso({ filas: [fila('s1', 'r1'), fila('s2', 'r1')] })
    const enviados = []
    const emisor = { async enviar(s, carga, op) { enviados.push([s.endpoint, carga.url, op.TTL, op.urgency]) } }
    const r = await enviarAvisosDelDia({ repo, emisor, ahora: AHORA })
    assert.equal(repo.llamadas.fecha, '2026-12-10')
    assert.deepEqual([r.dispositivos, r.avisos, r.enviados], [2, 2, 2])
    assert.deepEqual(enviados.map((e) => e[1]), ['/recibos/r1', '/recibos/r1'])
    assert.ok(enviados.every((e) => e[2] > 0 && e[3] === 'high'))
    assert.deepEqual(repo.llamadas.finales.map((f) => f[1]), ['enviado', 'enviado'])
  })

  test('lo ya registrado (otra ejecución, simultánea o anterior) no se vuelve a enviar', async () => {
    const repo = repoFalso({ filas: [fila('s1', 'r1'), fila('s1', 'r2')], reservas: { 's1:r1': { id: 'e0', reservado: false, motivo: 'ya_registrado' } } })
    const enviados = []
    const r = await enviarAvisosDelDia({ repo, emisor: { async enviar(s, c) { enviados.push(c.url) } }, ahora: AHORA })
    assert.deepEqual(enviados, ['/recibos/r2'])
    assert.deepEqual([r.repetidos, r.enviados], [1, 1])
  })

  test('suscripción expirada: se registra y no se insiste con ese dispositivo; los demás siguen', async () => {
    const repo = repoFalso({ filas: [fila('s1', 'r1'), fila('s1', 'r2'), fila('s2', 'r1')] })
    const emisor = { async enviar(s) { if (s.endpoint.endsWith('s1')) throw { statusCode: 410 } } }
    const r = await enviarAvisosDelDia({ repo, emisor, ahora: AHORA, pausa: 0 })
    assert.deepEqual([r.expiradas, r.enviados], [1, 1])
    assert.deepEqual(repo.llamadas.finales.map((f) => f[1]).sort(), ['enviado', 'expirada'])
    assert.equal(repo.llamadas.reservas.filter((x) => x.suscripcionId === 's1').length, 1, 'no se reserva el segundo aviso del dispositivo expirado')
  })

  test('fallos e inciertos se cuentan y registran con código corto', async () => {
    const repo = repoFalso({ filas: [fila('s1', 'r1'), fila('s2', 'r1')] })
    const emisor = { async enviar(s) { if (s.endpoint.endsWith('s1')) throw { statusCode: 400 }; throw new Error('Socket timeout') } }
    const logs = []
    const r = await enviarAvisosDelDia({ repo, emisor, ahora: AHORA, log: (...a) => logs.push(a.join(' ')) })
    assert.deepEqual([r.fallidos, r.inciertos, r.enviados], [1, 1, 0])
    assert.deepEqual(repo.llamadas.finales.map((f) => [f[1], f[2]]).sort(), [['fallido', 'push_400'], ['incierto', 'sin_respuesta']])
    assert.ok(logs.every((l) => !l.includes('https://')), 'los registros no contienen endpoints')
  })
})
