// Estado de los avisos en ESTE dispositivo (sin dependencias del navegador, para poder probarlo).
// Un dispositivo solo se muestra "activo" cuando el servidor confirmó la suscripción (entregó el aviso de prueba).

/**
 * Compatibilidad del navegador. entorno: { seguro, serviceWorker, pushManager, notification, ios, instalada, clave }.
 * Devuelve null si es compatible o el motivo: 'sin_clave' | 'inseguro' | 'ios_sin_instalar' | 'navegador'.
 */
export function motivoIncompatible(e) {
  if (!e.clave) return 'sin_clave'
  if (!e.seguro) return 'inseguro'
  if (e.serviceWorker && e.pushManager && e.notification) return null
  // iOS/iPadOS 16.4 o posterior solo admite Web Push en la app instalada en la pantalla de inicio
  if (e.ios && !e.instalada) return 'ios_sin_instalar'
  return 'navegador'
}

/**
 * Estado a mostrar.
 *  no_soportado · bloqueado (permiso denegado) · inactivo (sin suscripción o permiso no concedido)
 *  pendiente (registrada sin confirmar) · otra_cuenta (este navegador recibe avisos de otra cuenta)
 *  activo (confirmada por el servidor) · desconocido (no se pudo consultar al servidor)
 */
export function derivarEstado({ incompatible, permiso, haySuscripcion, claveCoincide = true, servidor }) {
  if (incompatible) return 'no_soportado'
  if (permiso === 'denied') return 'bloqueado'
  if (!haySuscripcion || permiso !== 'granted' || !claveCoincide) return 'inactivo'
  if (servidor === 'confirmada') return 'activo'
  if (servidor === 'pendiente') return 'pendiente'
  if (servidor === 'ajena') return 'otra_cuenta'
  if (servidor === 'inexistente') return 'inactivo'
  return 'desconocido'
}

export const TEXTO_ESTADO = {
  no_soportado: 'Este navegador no puede recibir avisos.',
  bloqueado: 'Bloqueaste las notificaciones de este sitio. Permítelas en la configuración del navegador y vuelve aquí.',
  inactivo: 'Este dispositivo no recibe avisos.',
  pendiente: 'Activación sin confirmar. Vuelve a activarla.',
  otra_cuenta: 'Este dispositivo recibe los avisos de otra cuenta.',
  activo: 'Este dispositivo recibe los avisos.',
  desconocido: 'No pudimos consultar el estado. Revisa tu conexión.',
}

export const TEXTO_INCOMPATIBLE = {
  sin_clave: 'Los avisos al dispositivo no están configurados en esta instalación.',
  inseguro: 'Los avisos solo funcionan con una conexión segura (https).',
  ios_sin_instalar: 'En iPhone y iPad, primero agrega Pagos Castillo a la pantalla de inicio (Compartir › Agregar a inicio) y ábrela desde allí.',
  navegador: 'Este navegador no admite avisos. Usa Chrome o Edge actualizados.',
}

/** base64url → bytes (applicationServerKey). */
export function bytesDeBase64url(texto) {
  const base64 = (texto + '='.repeat((4 - (texto.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

/** true si la clave con la que se creó la suscripción es la configurada (si cambió, hay que suscribirse de nuevo). */
export function mismaClave(claveSuscripcion, clave) {
  if (!claveSuscripcion) return true // el navegador no la expone: se asume la misma
  const a = new Uint8Array(claveSuscripcion)
  const b = bytesDeBase64url(clave)
  return a.length === b.length && a.every((x, i) => x === b[i])
}
