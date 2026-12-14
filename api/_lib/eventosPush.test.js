import test from 'node:test'
import assert from 'node:assert/strict'
import { procesarEventos } from './eventosPush.js'

test('recupera eventos reclamados y conserva los fallidos para reintento', async () => {
  const finalizados = []
  const repo = {
    async reclamarEventos() { return [{ id: 'e1', recibo_id: 'r1', token: 't1' }] },
    async finalizarEvento(...args) { finalizados.push(args) },
    async eventoPendiente() { return true },
    async notificacionesActivas() { return true },
    async avisosDelDia() { return [{ suscripcion_id: 's1', usuario_id: 'u1', recibo_id: 'r1', endpoint: 'https://fcm.googleapis.com/a', p256dh: 'x', auth: 'y' }] },
    async reservarCron() { return { grupo: 'g1', reservados: ['r1'] } },
    async finalizarLote() {},
  }
  await procesarEventos({ repo, emisor: { async enviar() { throw { statusCode: 503 } } }, ahora: new Date('2026-12-10T08:00:00Z'), pausa: 0 })
  assert.deepEqual(finalizados, [['e1', 't1', false]])
})
