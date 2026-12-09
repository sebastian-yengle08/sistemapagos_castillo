// Entrada al sistema con correo y contraseña. El perfil (asistente o gerente) lo trae la cuenta.
import { useState } from 'react'
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { claseInput } from '../components/ui'
import { Cristal, Halo } from '../components/Cristal'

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
      {/* Decoración: un anillo de luz fría alrededor y dos racimos de vidrio a los lados (solo adorno) */}
      <Halo className="-left-[30%] -top-[50%] h-[1000px] w-[1200px]" fuerza={0.75} />
      <Halo className="-bottom-[55%] -right-[30%] h-[1000px] w-[1200px]" fuerza={0.6} />
      <Cristal className="absolute -left-10 bottom-[6%] w-[11rem] opacity-80 sm:left-[7%] sm:w-[17rem] lg:w-[22rem]" />
      <Cristal className="absolute -right-12 top-[5%] w-[10rem] opacity-70 sm:right-[8%] sm:w-[15rem] lg:w-[20rem]" />

      <main className="relative w-full max-w-md bg-sup/95 px-6 py-8 sm:px-10 sm:py-10">
        <p className="text-[1.25rem] leading-none tracking-[-0.01em]">pagos castillo</p>
          <h1 className="mt-10 text-[2.6rem] sm:text-5xl">Inicia sesión</h1>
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

            <button type="submit" disabled={enviando} className="press inline-flex min-h-12 items-center justify-center gap-2 bg-tinta px-5 text-sobre-brasa disabled:opacity-60">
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
