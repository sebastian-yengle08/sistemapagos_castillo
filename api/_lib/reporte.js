// Reporte mensual por correo: periodo, datos, PDF y flujo de envío con reserva atómica.
// No depende de Vercel ni de una base concreta: recibe un "repositorio" y un transporte SMTP, así se prueba con Node.
// Basado en la implementación histórica (commit cfcbd83, api/_lib/reporte.js), adaptado al esquema actual
// (tabla pagos con anulaciones) y al generador PDF aprobado que también usa el navegador.
import { generarReportePdf } from '../../src/utils/reportePdf.js'
import { datosPeriodo } from '../../src/utils/analitica.js'
import { mapearRecibo } from '../../src/data/operaciones.js'
import { nombreMes } from '../../src/utils/fechas.js'

export const ZONA_REPORTE = 'America/Lima'
// El cron corre los días 1 a 3: el día 1 envía; los días 2 y 3 solo reintentan si el día 1 terminó en 'fallido'
// o 'sin_destinatario' (un envío 'enviado', 'procesando' o 'incierto' bloquea cualquier reintento automático).
export const ULTIMO_DIA_AUTOMATICO = 3
export const CORREO_VALIDO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

export const mesValido = (mes) => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(mes ?? ''))

/** Fecha civil en Lima de un instante, como "aaaa-mm-dd" (no depende de la zona del servidor). */
export function fechaLima(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA_REPORTE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)
}

/** Mes anterior a una fecha "aaaa-mm-dd", como "aaaa-mm" (enero → diciembre del año anterior). */
export function mesAnterior(fecha) {
  const [a, m] = fecha.split('-').map(Number)
  const total = a * 12 + (m - 1) - 1
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** Qué debe hacer el cron en un instante: el mes a reportar es siempre el anterior a la fecha de Lima. */
export function periodoAutomatico(ahora = new Date()) {
  const hoy = fechaLima(ahora)
  const dia = Number(hoy.slice(8, 10))
  return { hoy, dia, mes: mesAnterior(hoy), enVentana: dia >= 1 && dia <= ULTIMO_DIA_AUTOMATICO }
}

export const nombreDelMes = (mes) => `${nombreMes(Number(mes.slice(5, 7)))} de ${mes.slice(0, 4)}`

/** "ana.perez@gmail.com" → "an***@gmail.com" (se guarda y se muestra sin exponer el correo completo). */
export function enmascarar(correo) {
  const [usuario = '', dominio = ''] = String(correo ?? '').split('@')
  return `${usuario.slice(0, 2)}***@${dominio}`
}

const centimos = (n) => Math.round(Number(n || 0) * 100)
const soles = (c) => `S/ ${(c / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * Datos del reporte desde las filas de la base. Solo cuentan pagos VIGENTES y CONFIRMADOS:
 *  · se excluyen los anulados (incluye los sustituidos por una corrección: corregir_pago anula el anterior)
 *  · un pago de pasarela solo cuenta si su transacción quedó 'aprobada'
 *  · se excluyen obligaciones canceladas
 * Usa el mismo mapeo y el mismo cálculo de periodo que la pantalla Reportes, para que el PDF enviado coincida
 * con el que descarga el gerente. Los totales se recalculan en céntimos.
 */
export function datosReporte({ recibos, pagos, transacciones, mes }) {
  const aprobadas = new Set(transacciones.filter((t) => t.estado === 'aprobada').map((t) => t.id))
  const vigentes = pagos.filter((p) => !p.anulado_en && (p.origen !== 'pasarela' || aprobadas.has(p.transaccion_id)))
  const filas = recibos.filter((r) => !r.cancelado_en).map((r) => mapearRecibo(r, vigentes, transacciones))
  const datos = datosPeriodo(filas, mes)
  const pagado = datos.pagos.reduce((t, r) => t + centimos(r.pago?.monto ?? r.monto), 0)
  return {
    ...datos,
    totalPagado: pagado / 100,
    totalObligaciones: datos.obligaciones.reduce((t, r) => t + centimos(r.monto), 0) / 100,
    saldoActual: datos.pendientes.reduce((t, r) => t + centimos(r.monto), 0) / 100,
    totalPagadoCentimos: pagado,
  }
}

/** PDF del reporte con el diseño aprobado. Todo el texto queda en ASCII (los acentos van escapados). */
export function pdfReporte(datos, { mes, hoy }) {
  return Buffer.from(generarReportePdf({ ...datos, mes, hoy, pie: 'Pagos Castillo - Reporte enviado por correo' }), 'latin1')
}

/**
 * Clasifica un error de SMTP sin guardar la respuesta completa del servidor.
 *  · fallido: no se aceptó el mensaje (autenticación, conexión inicial, destinatario o mensaje rechazado con código 4xx/5xx)
 *  · incierto: el error no permite saber si el mensaje se aceptó (tiempo agotado, socket cortado, error desconocido)
 */
export function clasificarErrorSmtp(error) {
  const codigo = String(error?.code ?? '').toUpperCase()
  const respuesta = Number(error?.responseCode)
  if (Number.isInteger(respuesta) && respuesta >= 400 && respuesta < 600) return { estado: 'fallido', codigo: `smtp_${respuesta}` }
  if (['EAUTH', 'ECONNECTION', 'EDNS', 'ETLS', 'EENVELOPE', 'ENOAUTH', 'EOAUTH2'].includes(codigo)) return { estado: 'fallido', codigo: codigo.toLowerCase() }
  return { estado: 'incierto', codigo: codigo ? codigo.toLowerCase().slice(0, 40) : 'smtp_desconocido' }
}

const MENSAJES = {
  ya_registrado: 'El reporte automático de este mes ya fue registrado.',
  intentos_agotados: 'Se agotaron los intentos automáticos de este mes.',
  envio_en_curso: 'Ya hay un envío en curso. Espera a que termine.',
  limite_envios: 'Se alcanzó el límite de envíos manuales. Inténtalo más tarde.',
  solicitud_repetida: 'Esta solicitud ya se procesó.',
  mes_invalido: 'Elige un mes válido.',
  mes_futuro: 'No se puede enviar el reporte de un mes que aún no empieza.',
  solo_gerente: 'Solo el gerente puede enviar reportes.',
}
export const mensajeDe = (codigo) => MENSAJES[codigo] ?? 'No se pudo enviar el reporte.'

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
async function conReintentos(fn, intentos = 3, pausa = 300) {
  let ultimo
  for (let i = 0; i < intentos; i++) {
    try { return await fn() } catch (e) { ultimo = e; if (i < intentos - 1) await esperar(pausa * (i + 1)) }
  }
  throw ultimo
}

/**
 * Flujo completo de un envío. Nunca registra 'enviado' sin la aceptación del proveedor SMTP.
 * repo: { reservar, marcarInicioSmtp, finalizar, leerDatos, leerDestinatario }
 * transporte: objeto con sendMail (nodemailer o un doble de pruebas)
 * Devuelve { estado, codigo?, mes, ... } con estado: enviado | fallido | incierto | sin_destinatario | omitido | rechazado
 */
export async function enviarReporte({ repo, transporte, remitente, mes, origen, solicitud = null, solicitadoPor = null, ahora = new Date(), log = () => {} }) {
  let reserva
  try {
    reserva = await repo.reservar({ mes, origen, solicitud, solicitadoPor })
  } catch (e) {
    const codigo = e?.codigo ?? 'reserva_no_disponible'
    if (codigo === 'ya_registrado' || codigo === 'intentos_agotados') return { estado: 'omitido', codigo, mes }
    return { estado: 'rechazado', codigo, mes }
  }
  const cerrar = (resultado) => conReintentos(() => repo.finalizar(reserva.id, resultado))

  let datos, destinatario, pdf
  try {
    const [filas, correo] = await Promise.all([repo.leerDatos(), repo.leerDestinatario()])
    destinatario = typeof correo === 'string' ? correo.trim() : ''
    if (!destinatario || destinatario.length > 254 || !CORREO_VALIDO.test(destinatario)) {
      await cerrar({ estado: 'sin_destinatario', error: 'sin_destinatario' })
      return { estado: 'sin_destinatario', codigo: 'sin_destinatario', mes, id: reserva.id }
    }
    datos = datosReporte({ ...filas, mes })
    pdf = pdfReporte(datos, { mes, hoy: fechaLima(ahora) })
  } catch (e) {
    log('preparacion', e?.codigo ?? e?.code ?? 'error')
    await cerrar({ estado: 'fallido', error: 'preparacion' }).catch(() => {})
    return { estado: 'fallido', codigo: 'preparacion', mes, id: reserva.id }
  }

  // A partir de aquí, si el proceso se corta, la reserva vencida queda 'incierto' y no se reintenta sola
  try {
    await repo.marcarInicioSmtp(reserva.id)
  } catch {
    return { estado: 'fallido', codigo: 'reserva_perdida', mes, id: reserva.id }
  }

  const resumen = { pagos: datos.pagos.length, total: datos.totalPagadoCentimos / 100, destinatario: enmascarar(destinatario) }
  let resultado
  try {
    const info = await transporte.sendMail({
      from: `"Pagos Castillo" <${remitente}>`,
      to: destinatario,
      subject: `Reporte mensual de pagos - ${nombreDelMes(mes)}`,
      text: [
        `Adjuntamos el reporte de pagos de ${nombreDelMes(mes)}.`,
        '',
        `Pagos efectuados: ${datos.pagos.length}`,
        `Total pagado: ${soles(datos.totalPagadoCentimos)}`,
        '',
        `Este mensaje lo envió el sistema Pagos Castillo (${origen === 'automatico' ? 'envío automático mensual' : 'envío solicitado por el gerente'}).`,
      ].join('\n'),
      attachments: [{ filename: `reporte-pagos-castillo-${mes}.pdf`, content: pdf, contentType: 'application/pdf' }],
    })
    const aceptados = (info?.accepted ?? []).map((x) => String(x?.address ?? x).toLowerCase())
    const rechazados = info?.rejected ?? []
    if (aceptados.includes(destinatario.toLowerCase()) && rechazados.length === 0) {
      resultado = { estado: 'enviado', mensajeId: typeof info?.messageId === 'string' ? info.messageId : null }
    } else {
      resultado = { estado: 'fallido', error: 'smtp_rechazado' }
    }
  } catch (e) {
    const c = clasificarErrorSmtp(e)
    log('smtp', c.codigo)
    resultado = { estado: c.estado, error: c.codigo }
  }

  try {
    await cerrar({ ...resultado, ...resumen })
  } catch {
    // El proveedor ya respondió pero no se pudo guardar el resultado: la reserva quedará 'incierto' al vencer.
    log('registro', 'no_registrado')
    return { estado: resultado.estado === 'enviado' ? 'incierto' : resultado.estado, codigo: 'registro_pendiente', mes, id: reserva.id, ...resumen }
  }
  return { estado: resultado.estado, codigo: resultado.error ?? null, mes, id: reserva.id, ...resumen }
}
