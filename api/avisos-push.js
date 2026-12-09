// Avisos en el dispositivo (Web Push) cuando una deuda vence hoy.
//  - POST (con la sesión abierta): { accion: 'suscribir', suscripcion } o { accion: 'quitar', endpoint }.
//  - GET (Vercel Cron, todos los días 7:00 a. m. Lima): envía el aviso a cada dispositivo suscrito si hoy vence alguna deuda.
// Variables de entorno (Vercel): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...), CRON_SECRET,
// VITE_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY. En el navegador se usa VITE_VAPID_PUBLIC_KEY (la misma clave pública).
import { createClient } from '@supabase/supabase-js'
import * as webpush from 'web-push'
import { dinero, hoyLima } from './_lib/reporte.js'

const NECESARIAS = ['VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY', 'VAPID_SUBJECT', 'VITE_SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY']

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`

/** Configura las llaves. Si el contacto se guardó como "mailtocorreo@..." (sin los dos puntos), se corrige solo. */
function configurarPush() {
  const contacto = String(process.env.VAPID_SUBJECT).trim()
  const sujeto = /^https?:\/\//i.test(contacto) ? contacto : `mailto:${contacto.replace(/^mailto:?/i, '')}`
  // Al pegar las llaves en Vercel suelen colarse comillas, espacios o saltos de línea: se limpian.
  const limpiar = (t) => String(t ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, '')
  // La clave pública debe ser la misma con la que el navegador creó la suscripción (VITE_VAPID_PUBLIC_KEY).
  const publica = limpiar(process.env.VITE_VAPID_PUBLIC_KEY || process.env.VAPID_PUBLIC_KEY)
  webpush.setVapidDetails(sujeto, publica, limpiar(process.env.VAPID_PRIVATE_KEY))
}

export default async function handler(req, res) {
  try {
    const faltan = NECESARIAS.filter((k) => !process.env[k])
    if (faltan.length) return res.status(500).json({ ok: false, error: 'Falta configurar los avisos en el servidor.', faltan })
    const db = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })

    // ── Un dispositivo activa o quita sus avisos ──
    if (req.method === 'POST') {
      const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
      const { data: sesion } = token ? await db.auth.getUser(token) : { data: null }
      const usuario = sesion?.user
      const rol = usuario?.app_metadata?.rol
      if (!usuario || (rol !== 'asistente' && rol !== 'gerente')) return res.status(401).json({ ok: false, error: 'Inicia sesión para activar los avisos.' })
      const cuerpo = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {})
      if (cuerpo.accion === 'quitar') {
        if (typeof cuerpo.endpoint !== 'string') return res.status(400).json({ ok: false, error: 'Falta el dispositivo.' })
        await db.from('push_suscripciones').delete().eq('endpoint', cuerpo.endpoint)
        return res.status(200).json({ ok: true })
      }
      const s = cuerpo.suscripcion
      if (cuerpo.accion !== 'suscribir' || !s?.endpoint || !s?.keys?.p256dh || !s?.keys?.auth || !/^https:\/\//.test(s.endpoint)) {
        return res.status(400).json({ ok: false, error: 'Datos de suscripción no válidos.' })
      }
      const { error } = await db.from('push_suscripciones').upsert({ endpoint: s.endpoint, datos: s, usuario_id: usuario.id, rol })
      if (error) return res.status(500).json({ ok: false, error: 'No se pudo guardar el aviso. ¿Se ejecutó el SQL de avisos?' })
      // Aviso de confirmación por el mismo camino que el real: así se sabe en el momento si el dispositivo recibe
      let probado = false
      try {
        configurarPush()
        await webpush.sendNotification(s, JSON.stringify({ titulo: 'Avisos activados', texto: 'Te avisaremos el día que venza una deuda.', url: '/' }), { TTL: 300 })
        probado = true
      } catch (e) {
        console.error('[avisos-push] prueba', e.statusCode, e.message)
      }
      return res.status(200).json({ ok: true, probado })
    }

    // ── Envío diario (solo Vercel Cron) ──
    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET, POST')
      return res.status(405).json({ ok: false, error: 'Método no permitido.' })
    }
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
      return res.status(401).json({ ok: false, error: 'No autorizado.' })
    }
    const hoy = hoyLima()
    const { data: deudas, error: e1 } = await db.from('recibos').select('empresa,monto,fecha_limite').neq('estado', 'Pagado').lte('fecha_limite', hoy)
    if (e1) throw new Error(e1.message)
    const deHoy = deudas.filter((d) => d.fecha_limite === hoy)
    if (!deHoy.length) return res.status(200).json({ ok: true, enviados: 0, motivo: 'Hoy no vence ninguna deuda.' })
    const atrasadas = deudas.length - deHoy.length
    const total = deHoy.reduce((t, d) => t + Number(d.monto || 0), 0)
    const nombres = deHoy.slice(0, 2).map((d) => d.empresa).join(', ') + (deHoy.length > 2 ? ` y ${deHoy.length - 2} más` : '')
    const mensaje = JSON.stringify({
      titulo: deHoy.length === 1 ? 'Hoy vence 1 deuda' : `Hoy vencen ${deHoy.length} deudas`,
      texto: `${nombres} · ${dinero(total)}${atrasadas ? `. Además hay ${plural(atrasadas, 'vencida', 'vencidas')}.` : ''}`,
      url: '/',
    })

    configurarPush()
    const { data: subs, error: e2 } = await db.from('push_suscripciones').select('endpoint,datos')
    if (e2) throw new Error(e2.message)
    let enviados = 0
    const caducados = []
    await Promise.all(
      subs.map(async (s) => {
        try {
          await webpush.sendNotification(s.datos, mensaje, { TTL: 6 * 3600 })
          enviados++
        } catch (e) {
          if (e.statusCode === 404 || e.statusCode === 410) caducados.push(s.endpoint) // el dispositivo ya no existe
          else console.error('[avisos-push]', e.statusCode, e.message)
        }
      }),
    )
    if (caducados.length) await db.from('push_suscripciones').delete().in('endpoint', caducados)
    return res.status(200).json({ ok: true, deudasHoy: deHoy.length, enviados, retirados: caducados.length })
  } catch (e) {
    console.error('[avisos-push]', e)
    return res.status(500).json({ ok: false, error: 'No se pudieron enviar los avisos.' })
  }
}
