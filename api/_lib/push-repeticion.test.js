// Prueba repetirAvisos() de api/_lib/push.js (aviso cada 10 min, 18:00-23:00 Lima). No había pruebas previas de esta función:
// push.test.js y push-due.test.js cubren el aviso diario. Petición del usuario: "la notificación se mande cada 10 minutos"
// durante la exposición, "Hasta que se pague".
import test from 'node:test'
import assert from 'node:assert/strict'
import { bloqueDe, enVentanaRepeticion, repetirAvisos } from './push.js'

const fila = (s, r) => ({ suscripcion_id: s, usuario_id: 'u', endpoint: `https://fcm.googleapis.com/${s}`, p256dh: 'p', auth: 'a', recibo_id: r })
// Lima = UTC-5: 19:05 Lima = 00:05Z del día siguiente
const A_LAS_1905 = new Date('2026-12-16T00:05:30Z')
const A_LAS_1915 = new Date('2026-12-16T00:15:10Z')

function repoSimulado({ filas = [fila('s1', '1')], activos = true } = {}) {
  const claves = new Set(), finalizados = []
  return {
    finalizados,
    notificacionesActivas: async () => activos,
    avisosDelDia: async () => filas,
    // misma regla que la base: una reserva por dispositivo, obligación y bloque
    reservarRepeticion: async (s, u, bloque, recibos) => {
      const nuevos = recibos.filter(r => !claves.has(`${s}|${r}|${bloque}`))
      nuevos.forEach(r => claves.add(`${s}|${r}|${bloque}`))
      return nuevos.length ? { grupo: `g${claves.size}`, reservados: nuevos } : { grupo: null, reservados: [] }
    },
    finalizarRepeticion: async (...a) => { finalizados.push(a) },
  }
}

test('la ventana es de 18:00 a 22:59 en Lima', () => {
  assert.equal(enVentanaRepeticion(new Date('2026-12-15T22:59:00Z')), false) // 17:59
  assert.equal(enVentanaRepeticion(new Date('2026-12-15T23:00:00Z')), true)  // 18:00
  assert.equal(enVentanaRepeticion(new Date('2026-12-16T03:59:00Z')), true)  // 22:59
  assert.equal(enVentanaRepeticion(new Date('2026-12-16T04:00:00Z')), false) // 23:00
})

test('el bloque es el inicio del tramo de 10 minutos', () => {
  assert.equal(bloqueDe(A_LAS_1905), '2026-12-16T00:00:00.000Z')
  assert.equal(bloqueDe(A_LAS_1915), '2026-12-16T00:10:00.000Z')
})

test('fuera de la ventana no consulta ni envía nada', async () => {
  let consultas = 0
  const repo = { notificacionesActivas: async () => { consultas++; return true } }
  const r = await repetirAvisos({ repo, emisor: {}, ahora: new Date('2026-12-15T19:00:00Z') }) // 14:00 Lima
  assert.deepEqual([r.estado, r.codigo], ['omitido', 'fuera_de_ventana'])
  assert.equal(consultas, 0)
})

test('con avisos desactivados no envía', async () => {
  const r = await repetirAvisos({ repo: repoSimulado({ activos: false }), emisor: {}, ahora: A_LAS_1905 })
  assert.equal(r.codigo, 'avisos_desactivados')
})

test('envía en cada bloque y no repite dentro del mismo bloque', async () => {
  const repo = repoSimulado(), enviados = []
  const emisor = { enviar: async (s, carga, o) => { enviados.push({ carga, o }) } }
  const a = await repetirAvisos({ repo, emisor, ahora: A_LAS_1905 })
  const mismo = await repetirAvisos({ repo, emisor, ahora: new Date('2026-12-16T00:08:00Z') }) // mismo bloque 19:00
  const b = await repetirAvisos({ repo, emisor, ahora: A_LAS_1915 })
  assert.equal(a.enviados, 1)
  assert.equal(mismo.enviados, 0); assert.equal(mismo.repetidos, 1)
  assert.equal(b.enviados, 1)
  assert.equal(enviados.length, 2)
  assert.equal(enviados[0].carga.repetir, true)
  assert.ok(enviados[0].o.TTL <= 540, 'el aviso repetido caduca antes del siguiente')
  assert.deepEqual(repo.finalizados[0].slice(1, 3), ['u', 'enviado'])
})

test('con más de tres obligaciones envía un solo resumen por bloque', async () => {
  const filas = ['1', '2', '3', '4'].map(r => fila('s1', r)), cargas = []
  const r = await repetirAvisos({ repo: repoSimulado({ filas }), emisor: { enviar: async (s, c) => { cargas.push(c) } }, ahora: A_LAS_1905 })
  assert.equal(r.enviados, 1)
  assert.equal(cargas[0].texto, '4 obligaciones vencen hoy. Toca para revisarlas.')
})

test('si ya no queda ninguna obligación pendiente deja de avisar', async () => {
  const r = await repetirAvisos({ repo: repoSimulado({ filas: [] }), emisor: { enviar: async () => assert.fail('no debía enviar') }, ahora: A_LAS_1905 })
  assert.equal(r.dispositivos, 0)
})

test('un fallo de reserva se cuenta como fallido sin romper el resto', async () => {
  const repo = { ...repoSimulado(), reservarRepeticion: async () => { throw Object.assign(new Error('x'), { codigo: 'suscripcion_no_confirmada' }) } }
  const r = await repetirAvisos({ repo, emisor: { enviar: async () => assert.fail('no debía enviar') }, ahora: A_LAS_1905 })
  assert.equal(r.fallidos, 1)
})
