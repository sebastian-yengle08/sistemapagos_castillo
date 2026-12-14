import test from 'node:test'
import assert from 'node:assert/strict'
import { armarAvisos, enviarAvisosDelDia } from './push.js'

const fila = (s, r) => ({ suscripcion_id: s, usuario_id: 'u', endpoint: `https://fcm.googleapis.com/${s}`, p256dh: 'p', auth: 'a', recibo_id: r })

test('conserva identidad de cada obligación incluso si hay más de tres', () => {
  const [d] = armarAvisos(['1', '2', '3', '4'].map(r => fila('s', r)), '2026-12-15')
  assert.deepEqual(d.avisos.map(a => a.reciboId), ['1', '2', '3', '4'])
})

test('envía a un solo dispositivo a cualquier hora respetando la reserva', async () => {
  const enviados = []
  const repo = { notificacionesActivas: async () => true, avisosDelDia: async () => [fila('s1', '1'), fila('s2', '1')], reservarCron: async (s,u,f,ids) => ({ grupo: 'x', reservados: ids }), finalizarLote: async () => {} }
  await enviarAvisosDelDia({ repo, emisor: { enviar: async s => enviados.push(s.endpoint) }, ahora: new Date('2026-12-16T03:00:00Z'), suscripcionId: 's1' })
  assert.deepEqual(enviados, ['https://fcm.googleapis.com/s1'])
})

test('el cron resume solo los recibos reservados y no omite uno nuevo', async () => {
  const enviados = [], finalizados = []
  const repo = {
    notificacionesActivas: async () => true,
    avisosDelDia: async () => ['1', '2', '3', '4', '5'].map(r => fila('s1', r)),
    reservarCron: async () => ({ grupo: 'g', reservados: ['4', '5'] }),
    finalizarLote: async (...args) => finalizados.push(args),
  }
  await enviarAvisosDelDia({ repo, emisor: { enviar: async (s,c) => enviados.push(c) }, ahora: new Date('2026-12-15T14:00:00Z') })
  assert.equal(enviados.length, 1)
  assert.equal(enviados[0].texto, '2 obligaciones vencen hoy. Toca para revisarlas.')
  assert.deepEqual(finalizados[0].slice(0,3), ['g', 'u', 'enviado'])
})
