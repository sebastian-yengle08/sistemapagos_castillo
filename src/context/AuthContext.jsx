import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { cliente, config } from '../auth/cliente'
import { MENSAJES_CONFIG } from '../auth/config'
import { crearServicioAuth, ErrorAuth, MENSAJES } from '../auth/servicio'
import { definirActor } from '../data/store'
import { DATOS_CONECTADOS } from '../config/integracion'
import { INACTIVIDAD_MIN } from '../config/constantes'

const AuthContext = createContext(null)
const servicio = cliente ? crearServicioAuth(cliente) : null

const REVALIDAR_MS = 60_000 // cada cuánto se confirma el perfil con la base mientras la sesión está abierta
const FALLOS_MAX = 2 // verificaciones seguidas que pueden fallar antes de cerrar la sesión (nunca se concede por defecto)

const AVISOS = {
  expirada: 'Tu sesión venció. Vuelve a ingresar.',
  inactividad: 'Cerramos tu sesión por inactividad.',
  sin_acceso: 'Tu cuenta ya no tiene acceso a Pagos Castillo. Contacta al administrador.',
  sin_verificar: 'No pudimos verificar tu acceso. Vuelve a ingresar.',
}

/**
 * Estado de acceso:
 *  cargando  → se está comprobando si hay una sesión guardada
 *  sin_config→ faltan las variables públicas de Supabase (no hay modo simulado)
 *  sin_sesion→ hay que ingresar
 *  error     → no se pudo comprobar la sesión/perfil (red, base): NO se concede acceso; se puede reintentar
 *  activa    → sesión válida y perfil gerente|asistente confirmado por la base de datos
 */
export function AuthProvider({ children }) {
  const [acceso, setAcceso] = useState({ estado: servicio ? 'cargando' : 'sin_config', perfil: null, aviso: null })
  const cierreMio = useRef(false) // distingue "salí yo" de "la sesión terminó sola"
  const enCurso = useRef(false) // evita enviar el ingreso dos veces
  const fallos = useRef(0)

  const terminar = useCallback((aviso = null) => {
    cierreMio.current = true
    setAcceso({ estado: 'sin_sesion', perfil: null, aviso: aviso ? AVISOS[aviso] ?? aviso : null })
    definirActor(null)
    servicio?.cerrarSesion().finally(() => {
      cierreMio.current = false
    })
  }, [])

  // Al abrir: retomar la sesión de esta pestaña (si existe) solo después de confirmar el perfil con la base
  const restaurar = useCallback(async () => {
    if (!servicio) return
    setAcceso((a) => ({ ...a, estado: 'cargando', aviso: null }))
    try {
      const sesion = await servicio.restaurar()
      setAcceso(sesion ? { estado: 'activa', perfil: sesion.perfil, aviso: null } : { estado: 'sin_sesion', perfil: null, aviso: null })
    } catch (e) {
      setAcceso({ estado: 'error', perfil: null, aviso: e instanceof ErrorAuth ? e.message : MENSAJES.perfil_error })
    }
  }, [])
  useEffect(() => {
    restaurar()
  }, [restaurar])

  // Supabase avisa si la sesión terminó sola (token vencido que no se pudo renovar, cierre desde otra pestaña)
  useEffect(() => {
    if (!servicio) return undefined
    return servicio.escuchar((evento) => {
      if (evento === 'SIGNED_OUT' && !cierreMio.current) {
        setAcceso((a) => (a.estado === 'activa' ? { estado: 'sin_sesion', perfil: null, aviso: AVISOS.expirada } : a))
      }
    })
  }, [])

  // El actor del almacén local solo se fija cuando los datos reales estén conectados (etapa 3.1.D)
  useEffect(() => {
    definirActor(DATOS_CONECTADOS && acceso.estado === 'activa' ? acceso.perfil : null)
  }, [acceso])

  const ingresar = useCallback(async (correo, clave) => {
    if (!servicio) throw new ErrorAuth('otro', MENSAJES_CONFIG.faltan_variables)
    if (enCurso.current) return
    enCurso.current = true
    try {
      const { perfil } = await servicio.iniciarSesion(correo, clave)
      fallos.current = 0
      setAcceso({ estado: 'activa', perfil, aviso: null })
    } finally {
      enCurso.current = false
    }
  }, [])

  const cerrarSesion = useCallback(() => terminar(null), [terminar])
  const limpiarAviso = useCallback(() => setAcceso((a) => (a.aviso ? { ...a, aviso: null } : a)), [])

  // Un cambio de rol, un bloqueo o una baja se detectan sin esperar a que el token expire
  useEffect(() => {
    if (acceso.estado !== 'activa' || !servicio) return undefined
    let vivo = true
    let corriendo = false
    const revisar = async () => {
      if (corriendo || document.visibilityState === 'hidden') return
      corriendo = true
      try {
        const rol = await servicio.rolActual()
        if (!vivo) return
        fallos.current = 0
        if (!rol) terminar('sin_acceso')
        else setAcceso((a) => (a.estado === 'activa' && a.perfil !== rol ? { ...a, perfil: rol } : a))
      } catch (e) {
        if (!vivo) return
        if (e instanceof ErrorAuth && e.codigo === 'sesion_expirada') terminar('expirada')
        else if (++fallos.current >= FALLOS_MAX) terminar('sin_verificar')
      } finally {
        corriendo = false
      }
    }
    const reloj = setInterval(revisar, REVALIDAR_MS)
    document.addEventListener('visibilitychange', revisar)
    return () => {
      vivo = false
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', revisar)
    }
  }, [acceso.estado, terminar])

  // Si nadie toca la pantalla en INACTIVIDAD_MIN minutos, la sesión se cierra (por si queda abierta en un equipo compartido)
  useEffect(() => {
    if (acceso.estado !== 'activa') return undefined
    let ultimo = Date.now()
    const marcar = () => {
      ultimo = Date.now()
    }
    const vencida = () => Date.now() - ultimo > INACTIVIDAD_MIN * 60 * 1000
    const alVolver = () => {
      if (document.visibilityState === 'visible' && vencida()) terminar('inactividad')
    }
    const eventos = ['pointerdown', 'keydown', 'touchstart', 'scroll']
    eventos.forEach((e) => window.addEventListener(e, marcar, { passive: true }))
    document.addEventListener('visibilitychange', alVolver)
    const reloj = setInterval(() => vencida() && terminar('inactividad'), 15000)
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, marcar))
      document.removeEventListener('visibilitychange', alVolver)
      clearInterval(reloj)
    }
  }, [acceso.estado, terminar])

  const valor = useMemo(
    () => ({
      estado: acceso.estado,
      perfil: acceso.estado === 'activa' ? acceso.perfil : null,
      aviso: acceso.aviso,
      errorConfig: config.ok ? null : MENSAJES_CONFIG[config.motivo],
      ingresar,
      cerrarSesion,
      reintentar: restaurar,
      limpiarAviso,
    }),
    [acceso, ingresar, cerrarSesion, restaurar, limpiarAviso],
  )
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
