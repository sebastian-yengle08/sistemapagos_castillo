// Reglas del registro de pago, sin React, para usarlas en el formulario y en la verificación.
import { formatoSoles } from './dinero.js'

/**
 * Valida los datos del pago. Devuelve un objeto con los errores por campo (vacío si todo está bien).
 * Son las mismas reglas que tenía confirmar() en RegistrarPagoModal.
 */
export function validarPago({ totalPagado, montoBase, corrigiendo = false, esCuota = false, agregarInteres = false, interesTexto = '', interesNum = 0, fecha, hoy, medio, tieneFoto }) {
  const e = {}
  if (!(totalPagado > 0)) e.monto = 'El monto pagado debe ser mayor a cero.'
  else if (!corrigiendo && totalPagado < montoBase) e.monto = `El monto pagado no puede ser menor al monto ${esCuota ? 'de la cuota' : 'del recibo'} (${formatoSoles(montoBase)}).`
  if (agregarInteres && interesTexto !== '' && !Number.isFinite(interesNum)) e.interes = 'Escribe un monto válido para la mora o interés.'
  else if (agregarInteres && interesNum < 0) e.interes = 'La mora o interés no puede ser negativo.'
  else if (agregarInteres && interesNum > montoBase) e.interes = 'La mora o interés no puede ser mayor al monto de la cuota. Revisa que no tenga un dígito de más.'
  if (!fecha) e.fecha = 'Elige la fecha de pago.'
  else if (fecha > hoy) e.fecha = 'La fecha de pago no puede ser posterior a hoy.'
  if (!medio) e.medio = 'Elige cómo se pagó.'
  if (!tieneFoto) e.foto = 'Sube el comprobante.'
  return e
}

/**
 * Texto "Cuota N de M" para una cuota de préstamo. Usa recibo.cuota y numCuotas del préstamo;
 * si falta alguno, lo toma del código (forma PRE-0001-C3/12). Devuelve null si no es cuota.
 */
export function textoCuota(recibo, prestamos = []) {
  if (!recibo?.prestamoId) return null
  const delCodigo = /C(\d+)\/(\d+)\s*$/i.exec(recibo.codigo ?? '')
  const prestamo = prestamos.find((p) => p.id === recibo.prestamoId)
  const numero = recibo.cuota ?? (delCodigo ? Number(delCodigo[1]) : null)
  const total = prestamo?.numCuotas ?? (delCodigo ? Number(delCodigo[2]) : null)
  if (!numero) return null
  return total ? `Cuota ${numero} de ${total}` : `Cuota ${numero}`
}
