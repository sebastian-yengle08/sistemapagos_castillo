// Entrada al sistema con correo y contraseña. El perfil (asistente o gerente) lo trae la cuenta.
import { useState } from 'react'
import { AlertCircle, BellRing, CalendarCheck, Eye, EyeOff, Loader2, Wallet } from 'lucide-react'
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
    <div className="min-h-dvh bg-fondo lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Panel de marca: solo escritorio */}
      <aside className="hidden flex-col justify-between border-r border-borde p-12 text-white lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <span className="h-7 w-7 rounded-full bg-obra" aria-hidden="true" />
          <span className="text-xl font-bold tracking-tight">pagos castillo</span>
        </div>
        <div>
          <h2 className="max-w-md text-5xl font-bold leading-[0.95] tracking-[-0.021em] xl:text-7xl">Todos los pagos de la empresa, en orden y a la vista.</h2>
          <ul className="mt-8 flex max-w-md flex-col gap-4 text-lg text-suave">
            <li className="flex items-center gap-3"><CalendarCheck size={22} aria-hidden="true" /> Calendario con cada fecha de vencimiento</li>
            <li className="flex items-center gap-3"><BellRing size={22} aria-hidden="true" /> Avisos de lo que vence hoy y lo vencido</li>
            <li className="flex items-center gap-3"><Wallet size={22} aria-hidden="true" /> Registro de pagos en pocos toques</li>
          </ul>
        </div>
        <p className="text-sm text-terc">Empresa Castillo · Gestión de pagos</p>
      </aside>

      <div className="flex min-h-dvh flex-col items-center px-4 py-6 lg:justify-center lg:py-8">
        <main className="flex w-full max-w-sm flex-1 flex-col justify-center lg:max-w-md lg:flex-none">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="h-7 w-7 rounded-full bg-obra" aria-hidden="true" />
            <p className="text-xl font-bold tracking-tight">pagos castillo</p>
          </div>
          <h1 className="mt-8 text-4xl lg:mt-0 lg:text-5xl">Inicia sesión</h1>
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
        <footer className="mt-6 text-sm text-terc lg:hidden">Empresa Castillo · Gestión de pagos</footer>
      </div>
    </div>
  )
}
