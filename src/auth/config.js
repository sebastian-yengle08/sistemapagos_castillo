// Lectura y validación de la configuración PÚBLICA de Supabase (URL y clave anon/publishable).
// Es una función pura para poder probarla sin Vite. Nunca debe recibir ni leer claves de servicio.

/** @param {{DEV?: boolean, VITE_SUPABASE_URL?: string, VITE_SUPABASE_ANON_KEY?: string}} env */
export function leerConfig(env = {}) {
  const url = String(env.VITE_SUPABASE_URL ?? '').trim()
  const clave = String(env.VITE_SUPABASE_ANON_KEY ?? '').trim()
  if (!url || !clave) return { ok: false, motivo: 'faltan_variables' }
  let u
  try {
    u = new URL(url)
  } catch {
    return { ok: false, motivo: 'url_invalida' }
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
  if (u.protocol !== 'https:' && !(env.DEV === true && local && u.protocol === 'http:')) return { ok: false, motivo: 'url_insegura' }
  // Una clave de servicio jamás debe llegar al navegador: se rechaza si el JWT declara ese rol.
  if (declaraServicio(clave)) return { ok: false, motivo: 'clave_de_servicio' }
  return { ok: true, url: u.origin, clave }
}

function declaraServicio(clave) {
  if (clave.startsWith('sb_secret_')) return true
  const partes = clave.split('.')
  if (partes.length !== 3) return false
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/')
    const json = typeof atob === 'function' ? atob(base64) : Buffer.from(base64, 'base64').toString('utf8')
    return JSON.parse(json)?.role === 'service_role'
  } catch {
    return false
  }
}

export const MENSAJES_CONFIG = {
  faltan_variables: 'Falta configurar la conexión con Supabase (VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY).',
  url_invalida: 'La dirección de Supabase configurada no es válida.',
  url_insegura: 'La dirección de Supabase debe usar https.',
  clave_de_servicio: 'Se configuró una clave de servicio. Usa solo la clave pública (anon o publishable).',
}
