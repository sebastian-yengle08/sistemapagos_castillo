// Ingreso con Supabase Auth (correo y contraseña). Sustituye al PIN de la demostración.
// Conserva la composición de la pantalla anterior: panel de marca con el orbe 3D en escritorio, tarjeta de ingreso a la derecha.
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Info, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ErrorAuth, MENSAJES } from '../auth/servicio'
import { validarCredenciales } from '../auth/validacion'
import { Marca } from '../components/Layout'
import { useTema } from '../components/useTema'
import ControlTema from '../components/ControlTema'
import { Campo, claseBoton, claseInput } from '../components/ui'

const CAJA = 'flex items-start gap-2 rounded-xl border px-4 py-2 text-left font-semibold'
const CAJA_ERROR = `${CAJA} border-venc-bd bg-venc-bg text-venc-tx`
const CAJA_AVISO = `${CAJA} border-borde-fuerte bg-sup text-tinta`

export default function LoginPage() {
  const navegar = useNavigate()
  const { estado, aviso, errorConfig, ingresar, reintentar, limpiarAviso } = useAuth()
  const [theme, setTheme] = useTema()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [verClave, setVerClave] = useState(false)
  const [errores, setErrores] = useState({})
  const [errorGeneral, setErrorGeneral] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const enCurso = useRef(false)
  const campoCorreo = useRef(null)
  const campoClave = useRef(null)

  async function enviar(e) {
    e.preventDefault()
    if (enCurso.current) return // evita enviar dos veces con doble clic o Enter repetido
    const errs = validarCredenciales(correo, clave)
    setErrores(errs)
    setErrorGeneral(null)
    if (errs.correo) return campoCorreo.current?.focus()
    if (errs.clave) return campoClave.current?.focus()
    enCurso.current = true
    setEnviando(true)
    limpiarAviso()
    try {
      await ingresar(correo, clave)
      navegar('/deudas', { replace: true })
    } catch (err) {
      setErrorGeneral(err instanceof ErrorAuth ? err.message : MENSAJES.otro)
      setClave('') // la contraseña no se conserva tras un intento fallido
      campoClave.current?.focus()
    } finally {
      enCurso.current = false
      setEnviando(false)
    }
  }

  const sinConfig = estado === 'sin_config'
  const conError = estado === 'error'

  return (
    <div className="login-layout min-h-dvh bg-fondo lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Panel de marca: solo escritorio */}
      <aside className="login-panel hidden flex-col justify-between p-12 text-white lg:flex xl:p-16">
        <Marca />
        <div className="login-story">
          <div className="login-orb orb" aria-hidden="true"><i/><i/><i/></div>
          <h2 className="max-w-md text-4xl font-bold leading-tight xl:text-5xl">Tus obligaciones.<br/>Bajo control.</h2>
          <p className="mt-4 text-white/75">Gestión financiera en un solo lugar.</p>
        </div>
        <p className="text-sm text-white/70">Empresa Castillo · Gestión de pagos</p>
      </aside>

      <div className="flex min-h-dvh flex-col items-center px-4 py-5 lg:justify-center lg:py-8">
        <div className="self-end"><ControlTema theme={theme} setTheme={setTheme} /></div>
        <main className="flex w-full max-w-sm flex-1 flex-col items-center justify-center lg:max-w-md lg:flex-none lg:rounded-3xl lg:border lg:border-borde lg:bg-sup lg:px-10 lg:py-10 lg:shadow-[0_20px_25px_-5px_rgba(15,23,42,.08)]">
          <div className="login-mobile-brand lg:hidden"><Marca /><div className="orb" aria-hidden="true"><i /><i /><i /></div></div>
          <h1 className="mt-5 text-3xl font-bold lg:mt-0">Ingresa a tu cuenta</h1>
          <p className="mt-1 text-center text-suave">Usa el correo y la contraseña que te asignaron</p>

          {sinConfig && (
            <div className="mt-6 w-full" role="alert">
              <p className={CAJA_ERROR}>
                <AlertCircle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{errorConfig} Avisa al administrador: por ahora no es posible ingresar.</span>
              </p>
            </div>
          )}

          {conError && (
            <div className="mt-6 w-full space-y-3">
              <p role="alert" className={CAJA_ERROR}>
                <AlertCircle size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{aviso ?? MENSAJES.perfil_error}</span>
              </p>
              <button type="button" onClick={reintentar} className={claseBoton('secundario', { grande: true })}>Reintentar</button>
            </div>
          )}

          {!sinConfig && !conError && (
            <form className="mt-6 w-full space-y-4" onSubmit={enviar} noValidate aria-busy={enviando}>
              <div aria-live="polite">
                {aviso && (
                  <p role="status" className={CAJA_AVISO}>
                    <Info size={20} className="mt-0.5 shrink-0" aria-hidden="true" /> <span>{aviso}</span>
                  </p>
                )}
                {errorGeneral && (
                  <p role="alert" className={CAJA_ERROR}>
                    <AlertCircle size={20} className="mt-0.5 shrink-0" aria-hidden="true" /> <span>{errorGeneral}</span>
                  </p>
                )}
              </div>

              <Campo etiqueta="Correo" id="login-correo" error={errores.correo}>
                <input
                  ref={campoCorreo}
                  id="login-correo"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoFocus
                  value={correo}
                  onChange={(e) => { setCorreo(e.target.value); setErrores((x) => ({ ...x, correo: undefined })) }}
                  disabled={enviando}
                  aria-invalid={errores.correo ? 'true' : undefined}
                  className={claseInput(errores.correo)}
                />
              </Campo>

              <Campo etiqueta="Contraseña" id="login-clave" error={errores.clave}>
                <div className="relative">
                  <input
                    ref={campoClave}
                    id="login-clave"
                    name="password"
                    type={verClave ? 'text' : 'password'}
                    autoComplete="current-password"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={clave}
                    onChange={(e) => { setClave(e.target.value); setErrores((x) => ({ ...x, clave: undefined })) }}
                    disabled={enviando}
                    aria-invalid={errores.clave ? 'true' : undefined}
                    className={`${claseInput(errores.clave)} pr-14`}
                  />
                  <button
                    type="button"
                    onClick={() => setVerClave((v) => !v)}
                    aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    aria-pressed={verClave}
                    className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-lg text-suave hover:text-tinta focus-visible:outline-2 focus-visible:outline-brand"
                  >
                    {verClave ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                  </button>
                </div>
              </Campo>

              <button type="submit" disabled={enviando} className={claseBoton('primario', { grande: true })}>
                {enviando ? (<><Loader2 size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Ingresando…</>) : 'Ingresar'}
              </button>
            </form>
          )}
        </main>

        <footer className="mt-4 text-sm text-suave lg:hidden">Empresa Castillo · Gestión de pagos</footer>
      </div>
    </div>
  )
}
