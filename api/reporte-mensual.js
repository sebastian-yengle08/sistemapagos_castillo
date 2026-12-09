// Reporte mensual de pagos en PDF, enviado por correo (Gmail) al gerente.
//  - Automático: Vercel Cron lo llama el día 1 de cada mes y envía el reporte del mes anterior.
//  - Manual: el botón "Enviar reporte ahora" del gerente (Historial) lo pide para el mes que elija.
// Variables de entorno (en Vercel): GMAIL_USER, GMAIL_APP_PASSWORD, REPORT_TO, CRON_SECRET,
// VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY y SUPABASE_SERVICE_ROLE_KEY (nueva, secreta). Opcional: REPORTE_ORIGENES.
import { createClient } from '@supabase/supabase-js'
import nodemailer from 'nodemailer'
import { crearPdf, datosDelMes, dinero, hoyLima, mesAnterior, mesValido, nombreDelMes } from './_lib/reporte.js'

const NECESARIAS = ['GMAIL_USER', 'GMAIL_APP_PASSWORD', 'REPORT_TO', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
const MAX_ENVIOS_MANUALES = 3 // por ventana
const VENTANA_MIN = 10

/** El botón solo funciona desde el sitio publicado (no desde cualquier página). */
function origenPermitido(req) {
  const origen = req.headers.origin || ''
  const permitidos = (process.env.REPORTE_ORIGENES || 'https://sistemapagos-castillo.vercel.app')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (process.env.VERCEL_URL) permitidos.push(`https://${process.env.VERCEL_URL}`)
  return permitidos.includes(origen)
}

/** "ana.perez@gmail.com" → "an***@gmail.com" (para mostrarlo sin exponer el correo completo). */
function enmascarar(correo) {
  const [usuario, dominio] = String(correo).split('@')
  return `${usuario.slice(0, 2)}***@${dominio ?? ''}`
}

async function leerRecibos(db) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await db
      .from('recibos')
      .select('empresa,tipo,codigo,titular,fecha_limite,monto,estado,pago')
      .order('id')
      .range(desde, desde + 999)
    if (error) throw new Error(`No se pudieron leer los recibos: ${error.message}`)
    filas.push(...data)
    if (data.length < 1000) break
  }
  return filas.map((f) => ({
    empresa: f.empresa,
    tipo: f.tipo,
    codigo: f.codigo,
    titular: f.titular ?? '',
    fechaLimite: f.fecha_limite,
    monto: Number(f.monto),
    estado: f.estado,
    pago: f.pago ?? null,
  }))
}

/** Evita que alguien dispare el botón en bucle y llene el correo (si la tabla de registro no existe, no bloquea). */
async function demasiadosEnvios(db) {
  try {
    const desde = new Date(Date.now() - VENTANA_MIN * 60 * 1000).toISOString()
    const { count, error } = await db.from('reportes_enviados').select('id', { count: 'exact', head: true }).gte('enviado_en', desde)
    if (error) return false
    return (count ?? 0) >= MAX_ENVIOS_MANUALES
  } catch {
    return false
  }
}

async function registrarEnvio(db, fila) {
  try {
    await db.from('reportes_enviados').insert(fila)
  } catch {
    /* sin tabla de registro: el envío ya se hizo, no pasa nada */
  }
}

export default async function handler(req, res) {
  try {
    const esCron = !!process.env.CRON_SECRET && req.headers.authorization === `Bearer ${process.env.CRON_SECRET}`
    let mes
    let origen
    if (esCron) {
      mes = mesAnterior(hoyLima())
      origen = 'automatico'
    } else if (req.method === 'POST') {
      if (!origenPermitido(req)) return res.status(403).json({ ok: false, error: 'Este envío solo se puede pedir desde el sistema.' })
      const cuerpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {})
      mes = cuerpo.mes
      if (!mesValido(mes)) return res.status(400).json({ ok: false, error: 'Elige un mes válido.' })
      if (mes > hoyLima().slice(0, 7)) return res.status(400).json({ ok: false, error: 'No se puede pedir el reporte de un mes que aún no empieza.' })
      origen = 'manual'
    } else {
      res.setHeader('Allow', 'POST')
      return res.status(405).json({ ok: false, error: 'Método no permitido.' })
    }

    const faltan = NECESARIAS.filter((k) => !process.env[k])
    if (faltan.length) return res.status(500).json({ ok: false, error: 'Falta configurar el envío de correos en el servidor.', faltan })

    // Con el acceso por cuenta, las tablas ya no se leen sin sesión: el servidor usa la llave de servicio (nunca va al navegador)
    const db = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
    if (origen === 'manual') {
      // Solo una sesión abierta de gerente puede pedir el envío manual
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      const { data: sesion } = token ? await db.auth.getUser(token) : { data: null }
      if (sesion?.user?.app_metadata?.rol !== 'gerente') return res.status(401).json({ ok: false, error: 'Inicia sesión como gerente para enviar el reporte.' })
    }
    if (origen === 'manual' && (await demasiadosEnvios(db))) {
      return res.status(429).json({ ok: false, error: `Ya se enviaron ${MAX_ENVIOS_MANUALES} reportes hace poco. Espera unos ${VENTANA_MIN} minutos.` })
    }

    const datos = datosDelMes(await leerRecibos(db), mes)
    const pdf = await crearPdf({ datos })

    const transporte = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.GMAIL_USER, pass: String(process.env.GMAIL_APP_PASSWORD).replace(/\s+/g, '') },
    })
    const nombre = nombreDelMes(mes)
    const resumen = `Pagos realizados: ${datos.pagos.length}\nTotal pagado: ${dinero(datos.totalPagado)}\nDeudas sin pagar al cierre: ${datos.sinPagar.cantidad} (${dinero(datos.sinPagar.total)})`
    await transporte.sendMail({
      from: `"Pagos Castillo" <${process.env.GMAIL_USER}>`,
      to: process.env.REPORT_TO,
      subject: `Reporte mensual de pagos - ${nombre}`,
      text: `Adjuntamos el reporte de pagos de ${nombre}.\n\n${resumen}\n\nEste mensaje lo envió el sistema Pagos Castillo (${origen === 'automatico' ? 'envío automático' : 'envío pedido por el gerente'}).`,
      attachments: [{ filename: `reporte-pagos-${mes}.pdf`, content: Buffer.from(pdf), contentType: 'application/pdf' }],
    })
    await registrarEnvio(db, { mes, origen, pagos: datos.pagos.length, total: datos.totalPagado })

    return res.status(200).json({ ok: true, mes, nombreMes: nombre, pagos: datos.pagos.length, total: dinero(datos.totalPagado), enviadoA: enmascarar(process.env.REPORT_TO) })
  } catch (e) {
    console.error('[reporte-mensual]', e)
    return res.status(500).json({ ok: false, error: 'No se pudo enviar el reporte. Revisa la configuración del correo e inténtalo de nuevo.' })
  }
}
