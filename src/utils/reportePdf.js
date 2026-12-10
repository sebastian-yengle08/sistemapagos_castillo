import { estadoVisible } from './estado.js'
import { formatoFecha, nombreMes } from './fechas.js'
import { MARCA_PDF } from '../components/marca.js'

const escapar = texto => Array.from(String(texto ?? ''), c => {
  const n = c.charCodeAt(0)
  if (n >= 160 && n <= 255) return `\\${n.toString(8).padStart(3, '0')}`
  if (n < 32 || n > 126) return '?'
  return /[\\()]/.test(c) ? `\\${c}` : c
}).join('')
const cortar = (s, n) => String(s ?? '').length > n ? `${String(s).slice(0, n - 3)}...` : String(s ?? '')
const lineasTexto = (valor, ancho) => {
  const palabras = String(valor ?? '').split(/\s+/).flatMap(p => p.match(new RegExp(`.{1,${ancho}}`, 'g')) || [''])
  return palabras.reduce((lineas, palabra) => {
    const ultima = lineas.length - 1
    if (ultima >= 0 && `${lineas[ultima]} ${palabra}`.length <= ancho) lineas[ultima] += ` ${palabra}`
    else lineas.push(palabra)
    return lineas
  }, [])
}
const dinero = n => `S/ ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Un único generador PDF, con fuentes PDF estándar y coordenadas en puntos A4. Lo usan el navegador
// (Descargar PDF) y el servidor (envío por correo); `pie` solo cambia el texto del pie de página.
export function generarReportePdf({ mes, hoy, obligaciones, pagos, totalObligaciones, totalPagado, saldoActual, pie: textoPie = 'Pagos Castillo - Demostración local' }) {
  const paginas = []
  let pagina, y
  const txt = (x, alto, valor, size = 9, bold = false, color = '0.10 0.16 0.27') => {
    pagina.push(`${color} rg BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${alto} Td (${escapar(valor)}) Tj ET`)
  }
  const linea = (alto) => pagina.push(`0.86 0.89 0.93 RG 0.5 w 38 ${alto} m 557 ${alto} l S`)
  const nuevaPagina = () => {
    pagina = []; paginas.push(pagina); y = 744
    pagina.push('0.031 0.40 0.96 rg 0 790 595 52 re f')
    pagina.push(`q 0.8 0 0 -0.8 38 831 cm 1 1 1 RG 2.5 w 1 J 1 j ${MARCA_PDF} Q`)
    txt(74, 813, 'PAGOS CASTILLO', 13, true, '1 1 1')
    const titulo = `${nombreMes(Number(mes.slice(5, 7)))} de ${mes.slice(0, 4)}`
    txt(38, 769, `REPORTE MENSUAL  |  ${titulo}${mes === hoy.slice(0, 7) ? ' · Período parcial' : ''}  |  Generado: ${formatoFecha(hoy)}`, 9, true)
  }
  const encabezadoTabla = (titulo, pago) => {
    if (y < 135) nuevaPagina()
    txt(38, y, titulo, 12, true); y -= 22
    pagina.push(`0.92 0.95 0.99 rg 38 ${y - 7} 519 21 re f`)
    txt(46, y, 'EMPRESA / CATEGORÍA', 8, true)
    txt(295, y, pago ? 'FECHA PAGO' : 'VENCIMIENTO', 8, true)
    txt(390, y, 'IMPORTE', 8, true)
    txt(472, y, pago ? 'MEDIO' : 'ESTADO ACTUAL', 8, true)
    y -= 19
  }
  const tabla = (titulo, filas, pago) => {
    encabezadoTabla(titulo, pago)
    if (!filas.length) { txt(46, y, 'Sin registros en este período.', 9); y -= 22; return }
    for (const r of filas) {
      const nombre = lineasTexto(r.empresa, 34)
      const altura = 31 + Math.max(0, nombre.length - 1) * 11
      if (y - altura < 48) { nuevaPagina(); encabezadoTabla(`${titulo} (continuación)`, pago) }
      nombre.forEach((parte, i) => txt(46, y - i * 11, parte, 9, true))
      txt(46, y - nombre.length * 11, cortar(r.tipo, 30), 8)
      txt(295, y, formatoFecha(pago ? r.pago?.fecha : r.fechaLimite), 9)
      const monto = dinero(pago ? r.pago?.monto ?? r.monto : r.monto)
      txt(455 - monto.length * 5.0, y, monto, 9)
      const estado = estadoVisible(r, hoy)
      const colores = { Vencido: '0.68 0.15 0.22', Pagado: '0.04 0.43 0.28', Pendiente: '0.31 0.36 0.43', 'Vence pronto': '0.52 0.31 0.00' }
      txt(472, y, cortar(pago ? r.pago?.medio : estado, 16), 8, false, pago ? undefined : colores[estado])
      linea(y - altura + 14); y -= altura
    }
    y -= 10
  }
  nuevaPagina()
  pagina.push('0.90 0.94 1 rg 38 693 200 58 re f 0.95 0.96 0.98 rg 246 693 149 58 re f 403 693 154 58 re f')
  txt(48, 733, 'PAGOS EFECTIVOS', 8, true, '0.03 0.28 0.65')
  txt(48, 711, dinero(totalPagado), 15, true, '0.03 0.28 0.65')
  txt(256, 733, 'OBLIGACIONES', 8, true)
  txt(256, 712, dinero(totalObligaciones), 11, true)
  txt(413, 733, 'SALDO PENDIENTE ACTUAL', 7, true)
  txt(413, 712, dinero(saldoActual), 11, true)
  y = 675
  txt(38, y, 'Los estados y el saldo son actuales; no existe una instantánea del cierre histórico.', 8); y -= 28
  tabla('OBLIGACIONES POR VENCIMIENTO', obligaciones, false)
  tabla('PAGOS EFECTUADOS', pagos, true)
  const objetos = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>']
  const refs = []
  paginas.forEach((contenido, indice) => {
    const id = objetos.length + 1, streamId = id + 1
    refs.push(`${id} 0 R`)
    const pie = `0.35 0.40 0.48 rg BT /F1 8 Tf 38 30 Td (${escapar(textoPie)}) Tj ET BT /F1 8 Tf 475 30 Td (${escapar(`Página ${indice + 1} de ${paginas.length}`)}) Tj ET`
    const stream = `${contenido.join('\n')}\n${pie}`
    objetos.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamId} 0 R >>`)
    objetos.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
  })
  objetos[1] = `<< /Type /Pages /Count ${refs.length} /Kids [${refs.join(' ')}] >>`
  let archivo = '%PDF-1.4\n', posiciones = [0]
  objetos.forEach((o, i) => { posiciones.push(archivo.length); archivo += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = archivo.length
  archivo += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones.slice(1).map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return archivo
}
