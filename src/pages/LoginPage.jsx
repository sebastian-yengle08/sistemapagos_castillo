// Entrada al sistema con correo y contraseña. El perfil (asistente o gerente) lo trae la cuenta.
import { useState } from 'react'
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { claseInput } from '../components/ui'

export default function LoginPage() {
  const { ingresar } = useAuth()
  const [correo, setCorreo] = useState('')
  const [clave, setClave] = useState('')
  const [verClave, setVerClave] = useState(false)
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  const enviar = async (e) => {
    e.preventDefault()
    if (enviando) return
    if (!correo.trim() || !clave) {
      setError('Escribe tu correo y tu contraseña.')
      return
    }
    setEnviando(true)
    setError('')
    try {
      await ingresar(correo, clave)
    } catch (err) {
      setError(err.message || 'No se pudo entrar. Inténtalo de nuevo.')
      setEnviando(false)
    }
  }

  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-fondo px-4 py-10">
      {/* Decoración: cuadrícula tenue, brasa detrás del cuadro y talones de fondo (solo adorno) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 [background-image:linear-gradient(to_right,rgba(255,255,255,.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,.04)_1px,transparent_1px)] [background-size:56px_56px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-[34rem] w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-ember-glow/40 blur-[120px]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
        <Talon className="left-[8%] top-[16%] -rotate-3" cifra="5" rotulo="días de atraso" nombre="Ferretería El Constructor" monto="S/ 640.00" rojo />
        <Talon className="bottom-[14%] left-[14%] rotate-2" cifra="HOY" rotulo="vence" nombre="SEDALIB" monto="S/ 108.30" brasa />
        <Talon className="right-[7%] top-[22%] rotate-3" cifra="3" rotulo="días" nombre="Hidrandina" monto="S/ 342.10" />
        <Talon className="bottom-[18%] right-[10%] -rotate-2" cifra="12" rotulo="días" nombre="Movistar" monto="S/ 189.90" />
      </div>

      <main className="relative w-full max-w-md border border-borde-fuerte bg-sup px-6 py-8 shadow-[0_30px_80px_-20px_rgba(0,0,0,.9)] sm:px-10 sm:py-10">
        <div className="flex items-center gap-3">
          <span className="h-7 w-7 rounded-full bg-obra" aria-hidden="true" />
          <p className="text-xl font-bold tracking-tight">pagos castillo</p>
        </div>
          <h1 className="mt-6 text-4xl">Inicia sesión</h1>
          <p className="mt-2 text-suave">Entra con el correo y la contraseña de tu cuenta.</p>

          <form onSubmit={enviar} noValidate className="mt-8 flex flex-col gap-5">
            <div>
              <label htmlFor="correo" className="mb-1.5 block text-sm font-medium">Correo</label>
              <input
                id="correo"
                type="email"
                inputMode="email"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="nombre@empresa.com"
                className={claseInput(!!error)}
              />
            </div>
            <div>
              <label htmlFor="clave" className="mb-1.5 block text-sm font-medium">Contraseña</label>
              <div className="relative">
                <input
                  id="clave"
                  type={verClave ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  className={`${claseInput(!!error)} pr-12`}
                />
                <button
                  type="button"
                  onClick={() => setVerClave((v) => !v)}
                  className="press absolute inset-y-0 right-0 grid w-12 place-items-center text-suave hover:text-white"
                  aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-pressed={verClave}
                >
                  {verClave ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                </button>
              </div>
            </div>

            <div aria-live="polite" className="min-h-6">
              {error && (
                <p role="alert" className="sacudir flex items-center gap-2 text-sm font-medium text-venc-tx">
                  <AlertCircle size={18} aria-hidden="true" /> {error}
                </p>
              )}
            </div>

            <button type="submit" disabled={enviando} className="press brillo inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] bg-obra px-5 font-medium text-white disabled:opacity-60">
              {enviando ? <Loader2 size={20} className="animate-spin" aria-hidden="true" /> : null}
              {enviando ? 'Entrando…' : 'Entrar'}
            </button>
          </form>


        {!import.meta.env.VITE_SUPABASE_URL && import.meta.env.DEV && (
          <p className="mt-6 text-sm text-terc">Modo local sin Supabase: cualquier correo entra como asistente; uno que empiece con «gerente» entra como gerente.</p>
        )}
      </main>
    </div>
  )
}

/** Talón de adorno: imita una fila de deuda, solo para decorar el fondo del acceso. */
function Talon({ className, cifra, rotulo, nombre, monto, rojo, brasa }) {
  return (
    <div className={`absolute flex w-64 items-stretch border border-borde bg-sup/80 opacity-70 ${className}`}>
      <span className={`flex w-16 shrink-0 flex-col items-center justify-center px-1 py-2 text-center ${rojo ? 'bg-ember-smoke text-white' : brasa ? 'bg-obra text-white' : 'bg-sup3 text-white'}`}>
        <span className="text-2xl font-bold leading-none">{cifra}</span>
        <span className="mt-0.5 text-[0.55rem] font-bold uppercase leading-tight tracking-[0.06em]">{rotulo}</span>
      </span>
      <span className="flex min-w-0 flex-1 flex-col justify-center px-3 py-2">
        <span className="truncate text-sm font-bold">{nombre}</span>
        <span className="text-sm text-suave">{monto}</span>
      </span>
    </div>
  )
}
