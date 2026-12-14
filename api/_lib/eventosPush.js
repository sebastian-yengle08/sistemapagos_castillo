import { enviarAvisosDelDia } from './push.js'

export async function procesarEventos({ repo, emisor, ahora = new Date(), log = () => {}, pausa }) {
  const eventos = await repo.reclamarEventos()
  for (const evento of eventos) {
    let completo = false
    try {
      const resultado = await enviarAvisosDelDia({ repo, emisor, ahora, log, pausa, reciboId: evento.recibo_id })
      completo = !resultado.fallidos && !(await repo.eventoPendiente(evento.recibo_id, resultado.fecha))
    } catch (e) { log('evento', e?.codigo ?? 'error') }
    await repo.finalizarEvento(evento.id, evento.token, completo)
  }
  return eventos.length
}
