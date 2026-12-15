// Lectura automática del voucher: a partir del texto (OCR o PDF) busca montos, fechas,
// número de operación y referencias, y los compara con el pago que se va a registrar.
// Es una AYUDA para quien revisa: nunca reemplaza la revisión visual del comprobante.

const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, set: 9, sep: 9, oct: 10, nov: 11, dic: 12 }

/** Convierte "1,250.00", "1.250,00", "50,5" o "50" en número (o null). */
export function normalizarMonto(texto) {
  let t = String(texto).replace(/\s/g, '')
  if (!/^\d[\d.,]*$/.test(t)) return null
  const ultimoPunto = t.lastIndexOf('.')
  const ultimaComa = t.lastIndexOf(',')
  const sep = Math.max(ultimoPunto, ultimaComa)
  // Separador decimal: el último . o , seguido de 1-2 dígitos al final.
  if (sep >= 0 && t.length - sep - 1 <= 2 && t.length - sep - 1 > 0) {
    t = t.slice(0, sep).replace(/[.,]/g, '') + '.' + t.slice(sep + 1)
  } else {
    t = t.replace(/[.,]/g, '')
  }
  const n = Number(t)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

/** Montos encontrados en el texto. Prioriza los que llevan S/, PEN o «monto/importe/total». */
export function extraerMontos(texto) {
  const montos = new Set()
  const conMoneda = /(?:S\s*\/\s*\.?|PEN|soles|monto|importe|total|pagado|pago)\s*:?\s*(\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)/gi
  for (const m of texto.matchAll(conMoneda)) {
    const n = normalizarMonto(m[1])
    if (n !== null && n > 0) montos.add(n)
  }
  // Cualquier número con dos decimales también cuenta (muchos vouchers ponen el monto suelto).
  for (const m of texto.matchAll(/(?<![\d.,])(\d{1,3}(?:[.,]\d{3})*[.,]\d{2}|\d+[.,]\d{2})(?![\d.,]*\d)/g)) {
    const n = normalizarMonto(m[1])
    if (n !== null && n > 0) montos.add(n)
  }
  return [...montos]
}

const dosDigitos = (n) => String(n).padStart(2, '0')
function armarFecha(d, m, a) {
  let anio = Number(a)
  if (anio < 100) anio += 2000
  const dia = Number(d)
  const mes = Number(m)
  if (!(mes >= 1 && mes <= 12 && dia >= 1 && dia <= 31 && anio >= 2000 && anio <= 2100)) return null
  return `${anio}-${dosDigitos(mes)}-${dosDigitos(dia)}`
}

/** Fechas en formato YYYY-MM-DD: 15/12/2026, 15-12-26, 2026-12-15, 15 dic 2026, 15 de diciembre de 2026. */
export function extraerFechas(texto) {
  const fechas = new Set()
  for (const m of texto.matchAll(/(?<!\d)(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})(?!\d)/g)) {
    const f = armarFecha(m[1], m[2], m[3])
    if (f) fechas.add(f)
  }
  for (const m of texto.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/g)) {
    const f = armarFecha(m[3], m[2], m[1])
    if (f) fechas.add(f)
  }
  const sinTildes = texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  for (const m of sinTildes.matchAll(/(?<!\d)(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|set|sep|oct|nov|dic)[a-z]*\.?\s*(?:de(?:l)?\s+)?(\d{4}|\d{2})(?!\d)/g)) {
    const f = armarFecha(m[1], MESES[m[2]], m[3])
    if (f) fechas.add(f)
  }
  return [...fechas]
}

/** Número de operación (lo que sigue a «operación», «N° op.», «transacción», «código de operación»). */
export function extraerOperacion(texto) {
  const sinTildes = texto.normalize('NFD').replace(/[̀-ͯ]/g, '')
  const m = /(?:n(?:ro|um|°|º|o)?\.?\s*(?:de\s+)?)?(?:operacion|op\.|transaccion|cod(?:igo)?\.?\s*(?:de\s+)?operacion)\s*(?:n(?:ro|°|º|o)?\.?)?\s*[:#]?\s*([A-Z0-9-]{4,30})/i.exec(sinTildes)
  if (!m) return null
  const valor = m[1].replace(/-/g, '')
  return /\d{4,}/.test(valor) ? valor : null
}

const compacto = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

/**
 * Compara el texto leído del voucher con el pago.
 * esperado: { monto, fecha, referencias: string[] }
 * Devuelve { monto, fecha, referencia: 'coincide' | 'no_coincide' | 'no_encontrado', operacion, resultado }
 * resultado: 'coincide' (monto y fecha ok), 'discrepancia' o 'sin_lectura' (no se pudo leer texto útil).
 */
export function compararVoucher(texto, esperado) {
  const limpio = String(texto ?? '')
  const montos = extraerMontos(limpio)
  const fechas = extraerFechas(limpio)
  const operacion = extraerOperacion(limpio)
  const total = Math.round(Number(esperado.monto) * 100) / 100
  const monto = !montos.length ? 'no_encontrado' : montos.some((m) => Math.abs(m - total) <= 0.01) ? 'coincide' : 'no_coincide'
  const fecha = !fechas.length ? 'no_encontrado' : fechas.includes(esperado.fecha) ? 'coincide' : 'no_coincide'
  const texCompacto = compacto(limpio)
  const refs = (esperado.referencias ?? []).map(compacto).filter((r) => r.length >= 4)
  const referencia = !refs.length ? null : refs.some((r) => texCompacto.includes(r)) ? 'coincide' : 'no_encontrado'
  const legible = compacto(limpio).length >= 15 && (montos.length || fechas.length)
  const resultado = !legible ? 'sin_lectura' : monto === 'coincide' && fecha === 'coincide' ? 'coincide' : 'discrepancia'
  return { monto, fecha, referencia, operacion, montosLeidos: montos, fechasLeidas: fechas, resultado }
}
