// HU-00: entrada con PIN único. El PIN identifica a la persona (no se elige perfil).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Delete, AlertCircle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { MAX_INTENTOS_PIN, BLOQUEO_PIN_SEG } from '../config/constantes'
import { Marca } from '../components/Layout'
import { useTema } from '../components/useTema'
import ControlTema from '../components/ControlTema'

// Intentos fallidos: se guardan en este dispositivo para que recargar la página no los reinicie.
// Tras MAX_INTENTOS_PIN fallos se bloquea el teclado y cada bloqueo dura el doble que el anterior.
const CLAVE_INTENTOS = 'pagosCastillo.demo.intentosPin.v2'
const SIN_FALLOS = { fallos: 0, hasta: 0, bloqueos: 0 }
function leerIntentos() {
  try {
    return { ...SIN_FALLOS, ...(JSON.parse(localStorage.getItem(CLAVE_INTENTOS)) ?? {}) }
  } catch {
    return { ...SIN_FALLOS }
  }
}
function guardarIntentos(datos) {
  try {
    localStorage.setItem(CLAVE_INTENTOS, JSON.stringify(datos))
  } catch {
    /* sin almacenamiento: el bloqueo vale solo mientras la página siga abierta */
  }
}

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

export default function PinPage() {
  const { ingresar } = useAuth()
  const [theme, setTheme] = useTema()
  const [pin, setPin] = useState('')
  const [error, setError] = useState(false)
  const [revisando, setRevisando] = useState(false)
  const ocupado = useRef(false)
  const [bloqueoHasta, setBloqueoHasta] = useState(() => leerIntentos().hasta)
  const [ahora, setAhora] = useState(() => Date.now())
  const segundos = Math.max(0, Math.ceil((bloqueoHasta - ahora) / 1000))
  const bloqueado = segundos > 0
  const bloqueadoRef = useRef(false)
  bloqueadoRef.current = bloqueado
  useEffect(() => {
    if (!bloqueado) return undefined
    const reloj = setInterval(() => setAhora(Date.now()), 500)
    return () => clearInterval(reloj)
  }, [bloqueado])

  const verificar = useCallback(
    async (valor) => {
      ocupado.current = true
      setRevisando(true)
      const ok = await ingresar(valor)
      if (ok) {
        guardarIntentos({ ...SIN_FALLOS })
      } else {
        const intentos = leerIntentos()
        intentos.fallos += 1
        if (intentos.fallos >= MAX_INTENTOS_PIN) {
          intentos.hasta = Date.now() + BLOQUEO_PIN_SEG * 1000 * 2 ** intentos.bloqueos
          intentos.bloqueos += 1
          intentos.fallos = 0
          setBloqueoHasta(intentos.hasta)
          setAhora(Date.now())
        }
        guardarIntentos(intentos)
        setError(true)
        setPin('')
      }
      ocupado.current = false
      setRevisando(false)
    },
    [ingresar],
  )

  // El PIN vive también en una referencia para que varias teclas seguidas no se pierdan
  const valor = useRef('')
  const agregar = useCallback(
    (d) => {
      if (ocupado.current || bloqueadoRef.current || valor.current.length >= 4) return
      setError(false)
      valor.current += d
      setPin(valor.current)
      if (valor.current.length === 4) {
        const completo = valor.current
        ocupado.current = true // bloquea teclas mientras se revisa
        setTimeout(() => {
          valor.current = ''
          verificar(completo)
        }, 150)
      }
    },
    [verificar],
  )
  const borrar = useCallback(() => {
    if (ocupado.current || bloqueadoRef.current) return
    setError(false)
    valor.current = valor.current.slice(0, -1)
    setPin(valor.current)
  }, [])

  // El teclado físico también funciona
  useEffect(() => {
    const alTecla = (e) => {
      if (/^\d$/.test(e.key)) agregar(e.key)
      else if (e.key === 'Backspace') borrar()
    }
    window.addEventListener('keydown', alTecla)
    return () => window.removeEventListener('keydown', alTecla)
  }, [agregar, borrar])

  const tecla = 'pin-key'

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
          <p className="demo-label">Demostración local</p>
          <h1 className="mt-5 text-3xl font-bold lg:mt-0">Ingresa tu PIN</h1>
          <p className="mt-1 text-center text-suave">Código personal de 4 dígitos</p>

          <div className={`mt-6 flex gap-4 ${error ? 'sacudir' : ''}`} role="img" aria-label={`${pin.length} de 4 dígitos ingresados`}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-5 w-5 rounded-full border-2 transition-colors ${error ? 'border-[#dc2626] bg-[#dc2626]' : i < pin.length ? 'border-brand bg-brand' : 'border-slate-300 bg-transparent'}`} />
            ))}
          </div>

          <div className="mt-3 min-h-11" aria-live="polite">
            {error && !bloqueado && (
              <p role="alert" className="flex items-center gap-2 rounded-xl border border-venc-bd bg-venc-bg px-4 py-2 font-semibold text-venc-tx">
                <AlertCircle size={20} aria-hidden="true" /> PIN incorrecto. Intenta de nuevo.
              </p>
            )}
            {bloqueado && (
              <p role="alert" className="flex items-center gap-2 rounded-xl border border-venc-bd bg-venc-bg px-4 py-2 font-semibold text-venc-tx">
                <AlertCircle size={20} aria-hidden="true" /> Demasiados intentos. Espera {segundos} s para volver a intentar.
              </p>
            )}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-x-6 gap-y-3 sm:gap-x-8 sm:gap-y-4">
            {TECLAS.map((t) => (
              <button key={t} type="button" onClick={() => agregar(t)} disabled={revisando || bloqueado} className={tecla} aria-label={t}>
                {t}
              </button>
            ))}
            <span />
            <button type="button" onClick={() => agregar('0')} disabled={revisando || bloqueado} className={tecla} aria-label="0">
              0
            </button>
            <button type="button" onClick={borrar} className={`${tecla} !border-transparent !bg-transparent text-suave`} aria-label="Borrar último dígito">
              <Delete size={30} aria-hidden="true" />
            </button>
          </div>
        </main>

        <footer className="mt-4 text-sm text-suave lg:hidden">Empresa Castillo · Gestión de pagos</footer>
      </div>
    </div>
  )
}
