import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { definirActor, iniciarDatos, iniciarSincronizacion } from '../data/store'
import { cerrarSesionNube, hayNube, iniciarSesionNube, sesionNube } from '../data/persistencia'
import { INACTIVIDAD_MIN } from '../config/constantes'

const AuthContext = createContext(null)
const CLAVE_LOCAL = 'pagosCastillo.datos.v1'

let sincronizando = false
/** Carga los datos (ya con la sesión abierta) y deja la sincronización en marcha. */
async function cargarDatos() {
  await iniciarDatos()
  if (!sincronizando) {
    sincronizando = true
    iniciarSincronizacion() // los cambios de otros dispositivos aparecen solos
  }
}

/** Maneja quién ingresó (asistente o gerente) con su cuenta de correo y contraseña. */
export function AuthProvider({ children }) {
  const [perfil, setPerfil] = useState(null)
  const [cargando, setCargando] = useState(true)

  // Al abrir la app: si esta pestaña ya tenía una sesión, se retoma sin pedir la contraseña otra vez
  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const rol = await sesionNube()
        if (rol) {
          await cargarDatos()
          definirActor(rol)
          if (vivo) setPerfil(rol)
        }
      } finally {
        if (vivo) setCargando(false)
      }
    })()
    return () => {
      vivo = false
    }
  }, [])

  /** Entra con correo y contraseña. Lanza un Error con el mensaje para mostrar si algo falla. */
  const ingresar = useCallback(async (correo, clave) => {
    let rol
    if (hayNube) {
      rol = await iniciarSesionNube(correo, clave)
    } else if (import.meta.env.DEV) {
      // Solo para desarrollar sin Supabase: "gerente@..." entra como gerente y cualquier otro correo, como asistente
      rol = /^gerente/i.test(correo.trim()) ? 'gerente' : 'asistente'
    } else {
      throw new Error('El sistema no está conectado a Supabase. Avisa al administrador.')
    }
    await cargarDatos()
    definirActor(rol)
    setPerfil(rol)
  }, [])

  const bloquear = useCallback(() => {
    definirActor(null)
    setPerfil(null)
    cerrarSesionNube().catch(() => {})
    // Los datos que quedaron en este equipo se borran al salir
    if (hayNube) {
      try {
        localStorage.removeItem(CLAVE_LOCAL)
      } catch {
        /* ignorar */
      }
    }
  }, [])

  // Si nadie toca la pantalla en INACTIVIDAD_MIN minutos, la sesión se cierra (por si queda abierta en un equipo compartido)
  useEffect(() => {
    if (!perfil) return undefined
    let ultimo = Date.now()
    const marcar = () => {
      ultimo = Date.now()
    }
    const vencida = () => Date.now() - ultimo > INACTIVIDAD_MIN * 60 * 1000
    const alVolver = () => {
      if (document.visibilityState === 'visible' && vencida()) bloquear()
    }
    const eventos = ['pointerdown', 'keydown', 'touchstart', 'scroll']
    eventos.forEach((e) => window.addEventListener(e, marcar, { passive: true }))
    document.addEventListener('visibilitychange', alVolver)
    const reloj = setInterval(() => vencida() && bloquear(), 15000)
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, marcar))
      document.removeEventListener('visibilitychange', alVolver)
      clearInterval(reloj)
    }
  }, [perfil, bloquear])

  const valor = useMemo(() => ({ perfil, cargando, ingresar, bloquear }), [perfil, cargando, ingresar, bloquear])
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
