import { hoyISO, sumarDias } from './fechas.js'

/**
 * Estado que se MUESTRA de un recibo. Un recibo Pendiente cuya fecha lÃƒÂ­mite ya
 * pasÃƒÂ³ es Vencido (se calcula al mostrar, no hay proceso aparte).
 */
export function estadoVisible(recibo, hoy = hoyISO()) {
  if (recibo.estado === 'Pagado') return 'Pagado'
  if (recibo.fechaLimite < hoy) return 'Vencido'
  return recibo.fechaLimite <= sumarDias(hoy, 3) ? 'Vence pronto' : 'Pendiente'
}
