// Instancia del navegador: token de Supabase Auth en memoria y configuración pública de Vite.
import { cliente } from '../auth/cliente'
import { crearServicioPagoDirecto } from './servicio.js'
import { leerConfigDirecto } from './operar.js'
import { useEffect, useState } from 'react'

export const configDirecto = leerConfigDirecto(import.meta.env, globalThis.location?.hostname, globalThis.location?.protocol)

export const pagoDirecto = crearServicioPagoDirecto({
  obtenerToken: async () => (await cliente?.auth.getSession())?.data?.session?.access_token ?? null,
})

export function useEstadoDirecto() {
  const [estado, setEstado] = useState(null)
  useEffect(() => {
    let activo=true
    if (configDirecto.ok) pagoDirecto.estado().then((r) => { if (activo) setEstado(r.ok ? r.datos : {error:true}) })
    return () => { activo=false }
  }, [])
  return estado && estado.entorno === configDirecto.modo ? estado : null
}
