// Servicio de autenticación sobre Supabase Auth. Recibe el cliente por parámetro para poder probarlo con un doble.
//
// Fuente de verdad del perfil: la función de base de datos public.rol_actual() (migración 02). Lee la fila viva de
// auth.users en cada llamada, de modo que un cambio de rol, un bloqueo o una baja rigen de inmediato. El navegador NO
// confía en el JWT, en user_metadata ni en nada guardado en localStorage/sessionStorage. La base de datos sigue
// siendo la autoridad definitiva (RLS); esto solo decide qué muestra la interfaz.

export const ROLES = ['gerente', 'asistente']

/** Devuelve el rol solo si es exactamente uno de los dos válidos; cualquier otra cosa es null. */
export const rolValido = (rol) => (rol === 'gerente' || rol === 'asistente' ? rol : null)

export const MENSAJES = {
  credenciales: 'Correo o contraseña incorrectos.',
  red: 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.',
  limite: 'Demasiados intentos. Espera unos minutos antes de volver a intentar.',
  sin_perfil: 'Esta cuenta no tiene un perfil autorizado. Pide al administrador que se lo asigne.',
  sin_acceso: 'No se pudo iniciar sesión con esta cuenta. Contacta al administrador.',
  perfil_error: 'No se pudo verificar tu perfil. Inténtalo de nuevo en unos segundos.',
  sesion_expirada: 'Tu sesión venció. Vuelve a ingresar.',
  otro: 'No se pudo iniciar sesión. Inténtalo de nuevo.',
}

export class ErrorAuth extends Error {
  constructor(codigo, mensaje = MENSAJES[codigo] ?? MENSAJES.otro) {
    super(mensaje)
    this.name = 'ErrorAuth'
    this.codigo = codigo
  }
}

/** Traduce un error de Supabase Auth a un código propio, sin filtrar detalles técnicos ni distinguir correo de clave. */
export function clasificarError(error) {
  if (!error) return 'otro'
  const codigo = String(error.code ?? '')
  const texto = String(error.message ?? '')
  const estado = Number(error.status ?? 0)
  if (estado === 429 || /rate_limit/.test(codigo)) return 'limite'
  if (codigo === 'user_banned' || codigo === 'email_not_confirmed' || codigo === 'user_not_found') return 'sin_acceso'
  if (codigo === 'invalid_credentials' || /invalid login credentials/i.test(texto)) return 'credenciales'
  if (error.name === 'AuthRetryableFetchError' || /fetch|network|timeout|failed to/i.test(texto) || estado >= 500) return 'red'
  if (estado === 400 || estado === 401 || estado === 422) return 'credenciales'
  return 'otro'
}

const SESION_INVALIDA = new Set(['session_not_found', 'session_expired', 'bad_jwt', 'user_not_found', 'refresh_token_not_found', 'refresh_token_already_used'])

export function crearServicioAuth(cliente) {
  if (!cliente) throw new Error('crearServicioAuth: falta el cliente de Supabase')

  /** Rol vigente según la base de datos. null = sin perfil válido. Lanza ErrorAuth si no se pudo consultar. */
  async function rolActual() {
    let respuesta
    try {
      respuesta = await cliente.rpc('rol_actual')
    } catch {
      throw new ErrorAuth('perfil_error')
    }
    if (respuesta?.error) {
      const e = respuesta.error
      if (Number(e.status) === 401 || Number(e.status) === 403 || e.code === 'PGRST301') throw new ErrorAuth('sesion_expirada')
      throw new ErrorAuth('perfil_error')
    }
    return rolValido(respuesta?.data)
  }

  async function cerrarSesion() {
    try {
      await cliente.auth.signOut()
    } catch {
      /* si el servidor no responde, igual se limpia la sesión de este navegador */
    }
    try {
      await cliente.auth.signOut({ scope: 'local' })
    } catch {
      /* nada más que hacer */
    }
  }

  /** Correo + contraseña → { perfil, usuarioId }. Lanza ErrorAuth con un mensaje seguro para mostrar. */
  async function iniciarSesion(correo, clave) {
    let respuesta
    try {
      respuesta = await cliente.auth.signInWithPassword({ email: String(correo).trim(), password: clave })
    } catch {
      throw new ErrorAuth('red')
    }
    if (respuesta?.error) throw new ErrorAuth(clasificarError(respuesta.error))
    const usuarioId = respuesta?.data?.user?.id ?? null
    let perfil
    try {
      perfil = await rolActual()
    } catch (e) {
      await cerrarSesion() // sin poder verificar el perfil no se deja la sesión abierta
      throw e instanceof ErrorAuth ? e : new ErrorAuth('perfil_error')
    }
    if (!perfil) {
      await cerrarSesion()
      throw new ErrorAuth('sin_perfil')
    }
    return { perfil, usuarioId }
  }

  /**
   * Retoma una sesión guardada en esta pestaña. Devuelve null si no hay sesión, venció o la cuenta ya no tiene perfil.
   * Lanza ErrorAuth('red' | 'perfil_error') cuando no se pudo comprobar: en ese caso NO se concede acceso.
   */
  async function restaurar() {
    let sesion
    try {
      sesion = (await cliente.auth.getSession())?.data?.session
    } catch {
      throw new ErrorAuth('perfil_error')
    }
    if (!sesion) return null
    // getUser consulta al servidor: detecta sesiones revocadas, cuentas bloqueadas o dadas de baja
    let usuario
    try {
      const r = await cliente.auth.getUser()
      if (r?.error) {
        const codigo = String(r.error.code ?? '')
        if (SESION_INVALIDA.has(codigo) || [401, 403].includes(Number(r.error.status))) {
          await cerrarSesion()
          return null
        }
        throw new ErrorAuth(clasificarError(r.error) === 'red' ? 'red' : 'perfil_error')
      }
      usuario = r?.data?.user
    } catch (e) {
      if (e instanceof ErrorAuth) throw e
      throw new ErrorAuth('red')
    }
    if (!usuario) {
      await cerrarSesion()
      return null
    }
    let perfil
    try {
      perfil = await rolActual()
    } catch (e) {
      if (e instanceof ErrorAuth && e.codigo === 'sesion_expirada') {
        await cerrarSesion()
        return null
      }
      throw e
    }
    if (!perfil) {
      await cerrarSesion()
      return null
    }
    return { perfil, usuarioId: usuario.id }
  }

  /** Avisa de cambios de sesión hechos por Supabase (vencimiento, cierre en otra pestaña). Devuelve la función para dejar de escuchar. */
  function escuchar(alCambiar) {
    const { data } = cliente.auth.onAuthStateChange((evento, sesion) => alCambiar(evento, sesion))
    return () => data?.subscription?.unsubscribe?.()
  }

  return { iniciarSesion, restaurar, rolActual, cerrarSesion, escuchar }
}
