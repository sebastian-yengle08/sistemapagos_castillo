// Envío real de Web Push con claves VAPID. Solo en el servidor: la clave privada nunca llega al navegador.
import webpush from 'web-push'

// Al pegar las claves en Vercel suelen colarse comillas, espacios o saltos de línea (visto en la rama de avisos).
const limpiar = (t) => String(t ?? '').trim().replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, '')

/**
 * Lee la configuración VAPID. La clave pública del servidor debe ser la misma con la que el navegador creó la
 * suscripción (VITE_VAPID_PUBLIC_KEY, incluida en el build). Si las dos existen y difieren, no se envía nada.
 * Devuelve { ok: true, vapid } o { ok: false, faltan: [...] }.
 */
export function leerVapid(env = process.env) {
  const publicaServidor = limpiar(env.VAPID_PUBLIC_KEY)
  const publicaCliente = limpiar(env.VITE_VAPID_PUBLIC_KEY)
  const publica = publicaServidor || publicaCliente
  const privada = limpiar(env.VAPID_PRIVATE_KEY)
  const contacto = String(env.VAPID_SUBJECT ?? '').trim()
  const faltan = []
  if (!publica) faltan.push('VAPID_PUBLIC_KEY')
  if (!privada) faltan.push('VAPID_PRIVATE_KEY')
  if (!contacto) faltan.push('VAPID_SUBJECT')
  if (publicaServidor && publicaCliente && publicaServidor !== publicaCliente) faltan.push('VAPID_PUBLIC_KEY=VITE_VAPID_PUBLIC_KEY')
  if (faltan.length) return { ok: false, faltan }
  // "mailto:correo" o una URL https; si se guardó sin "mailto:" se corrige
  const sujeto = /^https:\/\//i.test(contacto) ? contacto : `mailto:${contacto.replace(/^mailto:?/i, '')}`
  return { ok: true, vapid: { subject: sujeto, publicKey: publica, privateKey: privada } }
}

/** Emisor con la interfaz que usa api/_lib/push.js: enviar(suscripcion, carga, { TTL, urgency }). */
export function crearEmisor(vapid) {
  return {
    async enviar(suscripcion, carga, opciones = {}) {
      return webpush.sendNotification(
        { endpoint: suscripcion.endpoint, keys: suscripcion.keys },
        JSON.stringify(carga),
        { ...opciones, vapidDetails: vapid, timeout: 10_000 },
      )
    },
  }
}
