import { identidadValida } from './mercadopago-directo.js'

function evidencia(data, requestId) {
  return {
    id: String(data.id), collector_id: String(data.collector_id), external_reference: data.external_reference,
    transaction_amount: data.transaction_amount, currency_id: data.currency_id, live_mode: data.live_mode,
    status: data.status, status_detail: data.status_detail, captured: data.captured,
    date_created: data.date_created, date_approved: data.date_approved,
    ultimos4: data.card?.last_four_digits, request_id: requestId,
  }
}

export function crearServicioDirecto({ repo, mp, proveedor, collector, entorno = 'sandbox', limite, minutos }) {
  async function observar(t, respuesta, actor) {
    const valor = respuesta.data?.collector_id
    const observado = ((typeof valor === 'string' && /^[1-9]\d{0,19}$/.test(valor)) || (Number.isSafeInteger(valor) && valor > 0)) ? String(valor) : null
    if (respuesta.requestId || (observado && observado !== t.collector_esperado)) {
      await repo.observar(t.id, t.operacion_key, respuesta.requestId ?? null, observado, actor)
    }
  }
  async function aplicar(t, id, actor) {
    const respuesta = await mp.consultar(id)
    await observar(t, respuesta, actor)
    if (!identidadValida(t, respuesta.data)) throw new Error('evidencia_invalida')
    return repo.aplicar(t.id, t.operacion_key, evidencia(respuesta.data, respuesta.requestId), actor)
  }
  async function marcar(t, error, actor) {
    try { await repo.incierta(t.id, t.operacion_key, error?.message === 'evidencia_invalida' ? 'evidencia_invalida' : 'respuesta_incierta', error?.requestId, actor) } catch { /* La reserva previa conserva el bloqueo aunque falle la base. */ }
  }
  async function crearPago(t, actor, tarjeta, capture) {
    try {
      const cuerpo = { transaction_amount:Number(t.monto), token:tarjeta.token, description:'Pago de obligación', installments:tarjeta.installments,
        payment_method_id:tarjeta.payment_method_id, payer:tarjeta.payer, capture, external_reference:t.referencia_externa }
      if (tarjeta.issuer_id) cuerpo.issuer_id = tarjeta.issuer_id
      const respuesta = await mp.crear(cuerpo, t.operacion_key)
      await observar(t, respuesta, actor)
      if (!identidadValida(t, respuesta.data)) throw new Error('evidencia_invalida')
      await repo.guardarId(t.id, t.operacion_key, String(respuesta.data.id), actor)
      return await aplicar({...t,payment_id:String(respuesta.data.id)}, String(respuesta.data.id), actor)
    } catch (error) { await marcar(t, error, actor); throw new Error('resultado_incierto') }
  }
  return {
    async pagarSolicitud(id, actor, tarjeta) {
      if (!await mp.cuenta(collector)) throw new Error('collector_no_verificado')
      const t = await repo.aprobar(id, proveedor, collector, actor, entorno, limite)
      return crearPago(t, actor, tarjeta, true)
    },
    async reservar(reciboId, actor, tarjeta) {
      if (await repo.categoria(reciboId) !== 'Proveedor') throw new Error('categoria_no_admitida')
      if (!await mp.cuenta(collector)) throw new Error('collector_no_verificado')
      const t = await repo.reservar(reciboId, proveedor, collector, actor, entorno, limite, minutos)
      return crearPago(t, actor, tarjeta, false)
    },
    async mutar(id, tipo, actor) {
      const anterior = await repo.leer(id)
      if (!anterior || anterior.proveedor_id !== proveedor || anterior.collector_esperado !== collector || anterior.entorno !== entorno) throw new Error('configuracion_invalida')
      if (tipo === 'captura' && entorno === 'produccion' && (!Number.isFinite(limite) || Number(anterior.monto) > limite)) throw new Error('limite_excedido')
      if (tipo === 'captura' && await repo.categoria(anterior.recibo_id) !== 'Proveedor') throw new Error('categoria_no_admitida')
      if (!await mp.cuenta(collector)) throw new Error('collector_no_verificado')
      const t = await repo.iniciar(id, tipo, actor)
      try {
        const previo = await mp.consultar(t.payment_id)
        await observar(t, previo, actor)
        if (!identidadValida(t, previo.data)) throw new Error('evidencia_invalida')
        if (previo.data.status !== 'authorized' || previo.data.status_detail !== 'pending_capture' || previo.data.captured !== false) {
          return await repo.aplicar(t.id, t.operacion_key, evidencia(previo.data, previo.requestId), actor)
        }
        if (tipo === 'captura' && (!Number.isFinite(Date.parse(t.vence_en)) || Date.parse(t.vence_en) <= Date.now())) throw new Error('limite_temporal_vencido')
        const respuesta = tipo === 'captura' ? await mp.capturar(t.payment_id, t.monto, t.operacion_key) : await mp.cancelar(t.payment_id, t.operacion_key)
        await observar(t, respuesta, actor)
        return await aplicar(t, t.payment_id, actor)
      } catch (error) { await marcar(t, error, actor); throw new Error('resultado_incierto') }
    },
    async conciliar(id, actor) {
      const t = await repo.leer(id)
      if (!t) throw new Error('transaccion_inexistente')
      if (!['procesando','incierta'].includes(t.estado)) return t
      if (t.proveedor_id !== proveedor || t.collector_esperado !== collector || t.entorno !== entorno || !await mp.cuenta(collector)) throw new Error('configuracion_invalida')
      try {
        const paymentId = t.payment_id ?? await mp.buscar(t.referencia_externa)
        if (!paymentId) {
          await repo.incierta(t.id, t.operacion_key, 'busqueda_sin_resultado', null, actor)
          return await repo.leer(id)
        }
        return await aplicar({...t,payment_id:paymentId}, paymentId, actor)
      } catch (error) { await marcar(t, error, actor); throw new Error('resultado_incierto') }
    },
  }
}
