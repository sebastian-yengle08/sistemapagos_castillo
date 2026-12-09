// Reporte mensual de pagos: arma los datos del mes y genera el PDF.
// No depende de Vercel ni de la base: recibe los recibos ya leídos, así se puede probar con Node.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre']

export const mesValido = (mes) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes))

/** "2026-11" → "Noviembre 2026" */
export function nombreDelMes(mes) {
  const [a, m] = mes.split('-').map(Number)
  return `${MESES[m - 1]} ${a}`
}

/** Hoy en Lima (UTC-5 todo el año, sin horario de verano), como "aaaa-mm-dd". No depende del idioma del servidor. */
export function hoyLima(ahora = new Date()) {
  return new Date(ahora.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10)
}

/** Mes anterior a una fecha "aaaa-mm-dd", como "aaaa-mm". */
export function mesAnterior(fecha) {
  const [a, m] = fecha.split('-').map(Number)
  const total = a * 12 + (m - 1) - 1
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** Último día de un mes "aaaa-mm", como "aaaa-mm-dd". */
export function finDeMes(mes) {
  const [a, m] = mes.split('-').map(Number)
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`
}

export const dinero = (n) => 'S/ ' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fechaCorta = (iso) => (iso ? iso.split('-').reverse().join('/') : '')

/**
 * Datos del reporte de un mes. recibos: [{ empresa, tipo, codigo, titular, fechaLimite, monto, estado, pago }].
 * "Pagos del mes" son los que se pagaron (fecha de pago) dentro del mes. Además se resume lo que seguía sin pagar al cierre.
 */
export function datosDelMes(recibos, mes) {
  const cierre = finDeMes(mes)
  const pagos = recibos
    .filter((r) => r.estado === 'Pagado' && r.pago?.fecha?.startsWith(mes))
    .sort((a, b) => (a.pago.fecha < b.pago.fecha ? -1 : a.pago.fecha > b.pago.fecha ? 1 : a.empresa.localeCompare(b.empresa)))
  const redondear = (n) => Math.round(n * 100) / 100
  const totalPagado = redondear(pagos.reduce((t, r) => t + (Number(r.pago.monto) || 0), 0))
  const totalMora = redondear(pagos.reduce((t, r) => t + (Number(r.pago.interes) || 0), 0))
  const porMedio = {}
  for (const r of pagos) {
    const medio = r.pago.medio || 'Sin medio'
    porMedio[medio] = redondear((porMedio[medio] ?? 0) + (Number(r.pago.monto) || 0))
  }
  // Deudas que al cierre del mes seguían sin pagar (con fecha límite hasta ese día)
  const sinPagar = recibos.filter((r) => r.estado !== 'Pagado' && r.fechaLimite <= cierre)
  const vencidas = sinPagar.filter((r) => r.fechaLimite < cierre)
  return {
    mes,
    pagos,
    totalPagado,
    totalMora,
    porMedio,
    sinPagar: { cantidad: sinPagar.length, total: redondear(sinPagar.reduce((t, r) => t + (Number(r.monto) || 0), 0)), vencidas: vencidas.length },
  }
}

// Las fuentes estándar del PDF solo entienden Latin-1: lo demás se cambia para que no falle.
const limpiar = (t) =>
  String(t ?? '')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7E -ÿ]/g, '?')

function ajustar(texto, fuente, tam, ancho) {
  let t = limpiar(texto)
  if (fuente.widthOfTextAtSize(t, tam) <= ancho) return t
  while (t.length > 1 && fuente.widthOfTextAtSize(`${t}...`, tam) > ancho) t = t.slice(0, -1)
  return `${t}...`
}

const COLUMNAS = [
  { titulo: 'Fecha pago', ancho: 62, valor: (r) => fechaCorta(r.pago.fecha) },
  { titulo: 'Acreedor', ancho: 150, valor: (r) => r.empresa },
  { titulo: 'Tipo', ancho: 56, valor: (r) => r.tipo },
  { titulo: 'Código', ancho: 108, valor: (r) => r.codigo },
  { titulo: 'Titular', ancho: 124, valor: (r) => r.titular || '-' },
  { titulo: 'Fecha límite', ancho: 62, valor: (r) => fechaCorta(r.fechaLimite) },
  { titulo: 'Monto pagado', ancho: 76, derecha: true, valor: (r) => dinero(r.pago.monto) },
  { titulo: 'Medio', ancho: 70, valor: (r) => r.pago.medio || '-' },
  { titulo: 'Voucher', ancho: 42, valor: (r) => (r.pago.foto ? 'Sí' : 'No') },
]

/** Genera el PDF (A4 horizontal). Devuelve los bytes. */
export async function crearPdf({ datos, generadoEn = new Date() }) {
  const pdf = await PDFDocument.create()
  const normal = await pdf.embedFont(StandardFonts.Helvetica)
  const negrita = await pdf.embedFont(StandardFonts.HelveticaBold)
  const AZUL = rgb(0.06, 0.13, 0.27)
  const GRIS = rgb(0.4, 0.45, 0.5)
  const LINEA = rgb(0.85, 0.87, 0.9)
  const ANCHO = 842
  const ALTO = 595
  const M = 36
  const anchoTabla = COLUMNAS.reduce((s, c) => s + c.ancho, 0)

  let pagina
  let y
  const encabezado = () => {
    pagina = pdf.addPage([ANCHO, ALTO])
    pagina.drawRectangle({ x: 0, y: ALTO - 52, width: ANCHO, height: 52, color: AZUL })
    pagina.drawText('Pagos Castillo', { x: M, y: ALTO - 33, size: 18, font: negrita, color: rgb(1, 1, 1) })
    const titulo = limpiar(`Reporte mensual de pagos - ${nombreDelMes(datos.mes)}`)
    pagina.drawText(titulo, { x: ANCHO - M - negrita.widthOfTextAtSize(titulo, 13), y: ALTO - 32, size: 13, font: negrita, color: rgb(1, 1, 1) })
    y = ALTO - 52 - 26
  }
  const cabeceraTabla = () => {
    pagina.drawRectangle({ x: M, y: y - 6, width: anchoTabla, height: 20, color: rgb(0.93, 0.95, 0.98) })
    let x = M
    for (const c of COLUMNAS) {
      const t = limpiar(c.titulo)
      const px = c.derecha ? x + c.ancho - 4 - negrita.widthOfTextAtSize(t, 8.5) : x + 4
      pagina.drawText(t, { x: px, y: y, size: 8.5, font: negrita, color: AZUL })
      x += c.ancho
    }
    y -= 22
  }

  encabezado()

  // Resumen
  pagina.drawText('Resumen del mes', { x: M, y, size: 13, font: negrita, color: AZUL })
  y -= 20
  const linea = (etiqueta, valor) => {
    pagina.drawText(limpiar(etiqueta), { x: M, y, size: 10.5, font: normal, color: GRIS })
    pagina.drawText(limpiar(valor), { x: M + 230, y, size: 10.5, font: negrita, color: rgb(0.1, 0.1, 0.12) })
    y -= 16
  }
  linea('Pagos realizados en el mes', String(datos.pagos.length))
  linea('Total pagado', dinero(datos.totalPagado))
  linea('Mora o interés incluidos', dinero(datos.totalMora))
  const medios = Object.entries(datos.porMedio)
  if (medios.length) linea('Por medio de pago', medios.map(([m, t]) => `${m}: ${dinero(t)}`).join('   '))
  linea('Deudas sin pagar al cierre del mes', `${datos.sinPagar.cantidad} (${dinero(datos.sinPagar.total)}), de ellas vencidas: ${datos.sinPagar.vencidas}`)
  y -= 12

  pagina.drawText('Pagos realizados', { x: M, y, size: 13, font: negrita, color: AZUL })
  y -= 22

  if (datos.pagos.length === 0) {
    pagina.drawText('No se registraron pagos en este mes.', { x: M, y, size: 11, font: normal, color: GRIS })
  } else {
    cabeceraTabla()
    for (const r of datos.pagos) {
      if (y < M + 40) {
        encabezado()
        cabeceraTabla()
      }
      let x = M
      for (const c of COLUMNAS) {
        const t = ajustar(c.valor(r), normal, 8.5, c.ancho - 8)
        const px = c.derecha ? x + c.ancho - 4 - normal.widthOfTextAtSize(t, 8.5) : x + 4
        pagina.drawText(t, { x: px, y, size: 8.5, font: normal, color: rgb(0.1, 0.1, 0.12) })
        x += c.ancho
      }
      pagina.drawLine({ start: { x: M, y: y - 5 }, end: { x: M + anchoTabla, y: y - 5 }, thickness: 0.5, color: LINEA })
      y -= 18
    }
    // Fila de total
    if (y < M + 40) {
      encabezado()
    }
    const totalTxt = `Total pagado: ${dinero(datos.totalPagado)}`
    pagina.drawText(totalTxt, { x: M + anchoTabla - 4 - negrita.widthOfTextAtSize(totalTxt, 10), y: y - 4, size: 10, font: negrita, color: AZUL })
  }

  // Pie de página en todas las hojas
  const paginas = pdf.getPages()
  const lima = new Date(generadoEn.getTime() - 5 * 3600 * 1000).toISOString()
  const generado = `${fechaCorta(lima.slice(0, 10))} ${lima.slice(11, 16)}`
  paginas.forEach((p, i) => {
    const pie = limpiar(`Generado el ${generado} (hora de Lima)   -   Página ${i + 1} de ${paginas.length}`)
    p.drawText(pie, { x: M, y: 18, size: 8, font: normal, color: GRIS })
  })

  pdf.setTitle(limpiar(`Reporte mensual de pagos - ${nombreDelMes(datos.mes)}`))
  pdf.setAuthor('Pagos Castillo')
  return pdf.save()
}
