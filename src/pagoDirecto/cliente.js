// Instancia del navegador: token de Supabase Auth en memoria y configuración pública de Vite.
import { cliente } from '../auth/cliente'
import { crearServicioPagoDirecto } from './servicio.js'
import { leerConfigDirecto } from './operar.js'

export const configDirecto = leerConfigDirecto(import.meta.env, globalThis.location?.hostname)

export const pagoDirecto = crearServicioPagoDirecto({
  obtenerToken: async () => (await cliente?.auth.getSession())?.data?.session?.access_token ?? null,
})
