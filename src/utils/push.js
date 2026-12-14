// Avisos en el dispositivo (Web Push), lado del navegador. Basado en la rama feat/avisos-push, adaptado:
// la activación la pide el usuario con un botón, y el dispositivo solo cuenta como activo cuando el servidor
// confirmó la suscripción tras la aceptación del aviso por el servicio push (api/avisos-push.js).
import { cliente } from '../auth/cliente'
import { bytesDeBase64url, derivarEstado, mismaClave, motivoIncompatible } from './pushEstado'

const CLAVE = String(import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '').trim()
const RUTA_SW = '/sw.js'

function entorno() {
  const nav = typeof navigator !== 'undefined' ? navigator : {}
  const ios = /iPad|iPhone|iPod/.test(nav.userAgent ?? '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1)
  return {
    clave: !!CLAVE,
    seguro: typeof window !== 'undefined' && window.isSecureContext,
    serviceWorker: 'serviceWorker' in nav,
    pushManager: typeof window !== 'undefined' && 'PushManager' in window,
    notification: typeof window !== 'undefined' && 'Notification' in window,
    ios,
    instalada: typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || nav.standalone === true),
  }
}

/** null si este navegador puede recibir avisos; si no, el motivo (ver TEXTO_INCOMPATIBLE). */
export const incompatibilidad = () => motivoIncompatible(entorno())

/** Registra el service worker de avisos (no guarda caché). Se llama al abrir la app. */
export function registrarServiceWorker() {
  if (incompatibilidad()) return
  navigator.serviceWorker.register(RUTA_SW, { scope: '/' }).catch(() => {})
}

async function suscripcionLocal() {
  const reg = await navigator.serviceWorker.getRegistration(RUTA_SW)
  return (await reg?.pushManager.getSubscription()) ?? null
}

class ErrorAvisos extends Error {
  constructor(mensaje, codigo) { super(mensaje); this.codigo = codigo }
}

async function pedir(cuerpo) {
  const { data } = await cliente.auth.getSession()
  const token = data?.session?.access_token
  if (!token) throw new ErrorAvisos('Tu sesión no es válida. Vuelve a ingresar.', 'sin_sesion')
  let r
  try {
    r = await fetch('/api/avisos-push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(cuerpo) })
  } catch {
    throw new ErrorAvisos('No hubo respuesta del servidor. Revisa tu conexión.', 'sin_respuesta')
  }
  const datos = await r.json().catch(() => ({}))
  if (!r.ok || datos.ok !== true) throw new ErrorAvisos(datos.error || 'No se pudo completar. Inténtalo de nuevo.', datos.codigo ?? 'error')
  return datos
}

/** Estado actual de los avisos en este dispositivo (ver derivarEstado). */
export async function consultarEstado() {
  const incompatible = incompatibilidad()
  if (incompatible) return { estado: 'no_soportado', motivo: incompatible }
  const permiso = Notification.permission
  let sub = null
  try { sub = await suscripcionLocal() } catch { /* sin registro */ }
  const claveCoincide = sub ? mismaClave(sub.options?.applicationServerKey, CLAVE) : true
  let servidor = null
  if (sub && permiso === 'granted' && claveCoincide) {
    try { servidor = (await pedir({ accion: 'estado', endpoint: sub.endpoint })).estado } catch { servidor = null }
  }
  return { estado: derivarEstado({ incompatible: null, permiso, haySuscripcion: !!sub, claveCoincide, servidor }), permiso }
}

/**
 * Activa los avisos en este dispositivo. Debe llamarse desde un clic (el navegador lo exige para pedir permiso).
 * reemplazar: crea una suscripción nueva aunque exista otra (p. ej. de otra cuenta en este navegador).
 */
export async function activarAvisos({ reemplazar = false } = {}) {
  const permiso = await Notification.requestPermission()
  if (permiso === 'denied') throw new ErrorAvisos('Bloqueaste las notificaciones de este sitio. Permítelas en la configuración del navegador.', 'bloqueado')
  if (permiso !== 'granted') throw new ErrorAvisos('No se activaron los avisos: no concediste el permiso.', 'sin_permiso')
  const reg = (await navigator.serviceWorker.getRegistration(RUTA_SW)) ?? (await navigator.serviceWorker.register(RUTA_SW, { scope: '/' }))
  await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (sub && (reemplazar || !mismaClave(sub.options?.applicationServerKey, CLAVE))) {
    await sub.unsubscribe().catch(() => {})
    sub = null
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDeBase64url(CLAVE) })
  try {
    await pedir({ accion: 'suscribir', suscripcion: sub.toJSON() })
  } catch (e) {
    // No anular cuando otro envío está en curso o su resultado es incierto.
    if (!['suscripcion_ajena', 'aviso_pendiente'].includes(e.codigo)) await sub.unsubscribe().catch(() => {})
    throw e
  }
}

/** Desactiva los avisos en este dispositivo: lo quita del servidor (si es de esta cuenta) y anula la suscripción. */
export async function desactivarAvisos() {
  const sub = await suscripcionLocal()
  if (!sub) return
  try {
    await pedir({ accion: 'quitar', endpoint: sub.endpoint })
  } finally {
    // Aunque el servidor no responda, la suscripción anulada deja de existir y el servidor la retira al primer envío (410)
    await sub.unsubscribe().catch(() => {})
  }
}
