import { deudasVisibles } from './demoRules.js'
import { sumarMeses } from '../utils/fechas.js'

export function sumarMontos(recibos) {
  return recibos.reduce((suma, recibo) => suma + Math.round(Number(recibo.monto || 0) * 100), 0) / 100
}

export function resumenDashboard(recibos, hoy) {
  const pendientes = deudasVisibles(recibos, hoy)
  const total = sumarMontos(pendientes)
  const meses = Array.from({ length: 12 }, (_, i) => composicionMes(recibos, sumarMeses(hoy, i - 11).slice(0, 7)))
  return { pendientes, total, meses }
}

/**
 * Composición de un mes por VENCIMIENTO: el mismo conjunto de obligaciones se divide en pagadas y pendientes,
 * con su importe original (no el monto del pago efectivo ni la fecha de pago). total === pagado + pendiente,
 * calculado en céntimos para que la suma sea exacta.
 */
export function composicionMes(recibos, mes) {
  const delMes = recibos.filter(r => r.fechaLimite?.startsWith(mes))
  const centimos = lista => lista.reduce((s, r) => s + Math.round(Number(r.monto || 0) * 100), 0)
  const pagadoC = centimos(delMes.filter(r => r.estado === 'Pagado'))
  const pendienteC = centimos(delMes.filter(r => r.estado !== 'Pagado'))
  return { mes, total: (pagadoC + pendienteC) / 100, pagado: pagadoC / 100, pendiente: pendienteC / 100, totalCentimos: pagadoC + pendienteC, pagadoCentimos: pagadoC, pendienteCentimos: pendienteC }
}

export function detalleMensual(recibos, mes) {
  const obligaciones = recibos.filter(r => r.fechaLimite?.slice(0, 7) === mes)
  const pendientes = obligaciones.filter(r => r.estado !== 'Pagado')
  const total = sumarMontos(obligaciones)
  return { obligaciones, pendientes, total, estado: !obligaciones.length ? 'vacio' : pendientes.length ? 'pendiente' : 'pagado' }
}

/** Total pagado a cada entidad por las obligaciones con vencimiento en el mes (importe del pago registrado), de mayor a menor. */
export function pagosPorEntidad(recibos, mes) {
  const totales = new Map()
  for (const r of recibos) {
    if (r.estado !== 'Pagado' || !r.fechaLimite?.startsWith(mes)) continue
    const entidad = r.empresa || 'Sin entidad'
    totales.set(entidad, (totales.get(entidad) ?? 0) + Math.round(Number(r.pago?.monto ?? r.monto ?? 0) * 100))
  }
  return [...totales].map(([entidad, centimos]) => ({ entidad, total: centimos / 100 })).sort((a, b) => b.total - a.total || a.entidad.localeCompare(b.entidad))
}
