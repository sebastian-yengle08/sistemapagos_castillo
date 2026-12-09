// Cálculos de mora/interés y total pagado de las cuotas de préstamo.

/**
 * Mora o interés de un pago. Los pagos antiguos no tienen el campo `interes`:
 * en ese caso se toma como interés el excedente sobre el monto de la cuota.
 */
export function interesDePago(pago, montoCuota) {
  if (!pago) return 0
  if (pago.interes != null) return Math.max(0, Number(pago.interes) || 0)
  const diferencia = (Number(pago.monto) || 0) - (Number(montoCuota) || 0)
  return Math.max(0, Math.round(diferencia * 100) / 100)
}

/** Mora o interés registrado en una cuota. */
export function interesCuota(recibo) {
  return interesDePago(recibo?.pago, recibo?.monto)
}

/** Total pagado de una cuota: el pago real si ya está pagada; si no, monto + interés. */
export function totalPagoCuota(recibo) {
  const monto = Number(recibo?.monto) || 0
  if (recibo?.pago) return Number(recibo.pago.monto) || monto
  return Math.round((monto + interesCuota(recibo)) * 100) / 100
}

/**
 * Indicadores de presentación a partir de resumenPrestamo (store.js). No cambia ninguna fórmula:
 * - saldoCuotas: suma del monto de las cuotas no pagadas (sin mora ni interés).
 * - pagadoCuotas: suma del monto programado de las cuotas pagadas (total programado − saldo).
 * - interesRegistrado: mora/interés registrado en los pagos, informado aparte y nunca sumado al saldo.
 */
export function indicadoresPrestamo(resumen, estadoDe) {
  const { cuotas, pagadas, total, saldo, totalCuotas } = resumen
  const pendientes = cuotas.filter((c) => c.estado !== 'Pagado')
  const vencidas = pendientes.filter((c) => estadoDe(c) === 'Vencido')
  const interesRegistrado = Math.round(cuotas.filter((c) => c.estado === 'Pagado').reduce((t, c) => t + interesCuota(c), 0) * 100) / 100
  return {
    saldoCuotas: Math.round(saldo * 100) / 100,
    pagadoCuotas: Math.round((totalCuotas - saldo) * 100) / 100,
    totalProgramado: totalCuotas,
    pagadas,
    pendientes: pendientes.length,
    total,
    vencidas: vencidas.length,
    proxima: pendientes[0] ?? null,
    interesRegistrado,
    porcentaje: total ? Math.round((pagadas / total) * 100) : 0,
  }
}

/** Estado general de un préstamo según sus cuotas (texto y tono visual). */
export function estadoPrestamo(ind) {
  if (ind.total > 0 && ind.pendientes === 0) return { texto: 'Cuotas completadas', tono: 'pag' }
  if (ind.vencidas > 0) return { texto: `${ind.vencidas} ${ind.vencidas === 1 ? 'cuota vencida' : 'cuotas vencidas'}`, tono: 'venc' }
  return { texto: 'Al día', tono: 'info' }
}
