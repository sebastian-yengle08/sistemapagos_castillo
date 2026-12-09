import { deudasVisibles } from './demoRules.js'
import { sumarMeses } from '../utils/fechas.js'

export function sumarMontos(recibos) {
  return recibos.reduce((suma, recibo) => suma + Math.round(Number(recibo.monto || 0) * 100), 0) / 100
}

export function resumenDashboard(recibos, hoy) {
  const pendientes = deudasVisibles(recibos, hoy)
  const total = sumarMontos(pendientes)
  const meses = Array.from({ length: 12 }, (_, i) => {
    const mes = sumarMeses(hoy, i - 11).slice(0, 7)
    return { mes, total: sumarMontos(recibos.filter(r => r.fechaLimite.startsWith(mes))) }
  })
  return { pendientes, total, meses }
}
