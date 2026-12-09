// Avisos en el dispositivo (Web Push). Lo usan src/components/AvisosPush.jsx (botón) y src/main.jsx (registro).
// El servidor (api/avisos-push.js) envía el aviso cada mañana si hoy vence una deuda; llega aunque la app esté cerrada.
import { tokenNube } from '../data/persistencia'

const CLAVE = import.meta.env.VITE_VAPID_PUBLIC_KEY

/** true si este navegador puede recibir avisos y el sistema tiene la clave configurada. */
export const avisosDisponibles = () =>
  !!CLAVE && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Registra el service worker (solo sirve para mostrar los avisos; no guarda archivos en caché). */
export function registrarAvisos() {
  if (!avisosDisponibles()) return
  navigator.serviceWorker.register('/sw.js').catch(() => {})
}

/** 'activo' | 'inactivo' | 'bloqueado' (el usuario negó el permiso en el navegador). */
export async function estadoAvisos() {
  if (Notification.permission === 'denied') return 'bloqueado'
  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js')
    const sub = await reg?.pushManager.getSubscription()
    return sub && Notification.permission === 'granted' ? 'activo' : 'inactivo'
  } catch {
    return 'inactivo'
  }
}

const aBytes = (base64url) => {
  const base64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
}

async function pedir(cuerpo) {
  const token = await tokenNube()
  if (!token) throw new Error('Inicia sesión con tu cuenta para activar los avisos.')
  const r = await fetch('/api/avisos-push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(cuerpo),
  })
  const datos = await r.json().catch(() => ({}))
  if (!r.ok || !datos.ok) throw new Error(datos.error || 'No se pudo completar. Inténtalo de nuevo.')
  return datos
}

/** Pide permiso, suscribe este dispositivo y lo registra en el servidor. Lanza un Error con un mensaje claro. */
export async function activarAvisos() {
  const permiso = await Notification.requestPermission()
  if (permiso !== 'granted') throw new Error('No se activaron los avisos: el permiso no fue concedido.')
  const reg = (await navigator.serviceWorker.getRegistration('/sw.js')) ?? (await navigator.serviceWorker.register('/sw.js'))
  await navigator.serviceWorker.ready
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(CLAVE) }))
  const { probado } = await pedir({ accion: 'suscribir', suscripcion: sub.toJSON() })
  return !!probado // true si el servidor ya envió el aviso de prueba
}

/** Quita los avisos de este dispositivo. */
export async function quitarAvisos() {
  const reg = await navigator.serviceWorker.getRegistration('/sw.js')
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  const endpoint = sub.endpoint
  await sub.unsubscribe()
  await pedir({ accion: 'quitar', endpoint }).catch(() => {}) // si no llega al servidor, el envío lo retira cuando falle
}
