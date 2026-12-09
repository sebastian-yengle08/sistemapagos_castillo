// HU-00: entrada con PIN único. El PIN identifica a la persona (no se elige perfil).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Building2, Delete, AlertCircle, CalendarCheck, BellRing, Wallet } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { MAX_INTENTOS_PIN, BLOQUEO_PIN_SEG } from '../config/constantes'

// Intentos fallidos: se guardan en este dispositivo para que recargar la página no los reinicie.
// Tras MAX_INTENTOS_PIN fallos se bloquea el teclado y cada bloqueo dura el doble que el anterior.
const CLAVE_INTENTOS = 'pagosCastillo.intentosPin'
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

  const tecla = 'press grid h-16 w-16 place-items-center rounded-2xl border border-borde-fuerte bg-sup text-3xl font-semibold text-tinta shadow-[0_1px_0_rgba(11,13,16,.04)] hover:bg-sup3 sm:h-20 sm:w-20 lg:h-[84px] lg:w-[84px]'

  return (
    <div className="min-h-dvh bg-fondo lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      {/* Panel de marca: solo escritorio */}
      <aside className="hidden flex-col justify-between bg-brand-darker bg-[radial-gradient(60%_50%_at_15%_10%,rgba(120,140,170,.22),transparent),radial-gradient(50%_40%_at_95%_100%,rgba(255,255,255,.06),transparent)] p-12 text-white lg:flex xl:p-16">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/15 text-white">
            <Building2 size={26} aria-hidden="true" />
          </span>
          <span className="text-2xl text-white"><span className="font-semibold">Pagos </span><span className="font-display font-semibold">Castillo</span></span>
        </div>
        <div>
          <h2 className="max-w-md font-display text-4xl font-semibold leading-tight xl:text-5xl">Todos los pagos de la empresa, en orden y a la vista.</h2>
          <ul className="mt-8 flex max-w-md flex-col gap-4 text-lg text-white/90">
            <li className="flex items-center gap-3"><CalendarCheck size={24} aria-hidden="true" /> Calendario con cada fecha de vencimiento</li>
            <li className="flex items-center gap-3"><BellRing size={24} aria-hidden="true" /> Avisos de lo que vence hoy y lo vencido</li>
            <li className="flex items-center gap-3"><Wallet size={24} aria-hidden="true" /> Registro de pagos en pocos toques</li>
          </ul>
        </div>
        <p className="text-sm text-white/70">Empresa Castillo · Gestión de pagos</p>
      </aside>

      <div className="flex min-h-dvh flex-col items-center px-4 py-5 lg:justify-center lg:py-8">
        <main className="flex w-full max-w-sm flex-1 flex-col items-center justify-center lg:max-w-md lg:flex-none lg:rounded-3xl lg:border lg:border-borde lg:bg-sup lg:px-10 lg:py-10 lg:shadow-[0_24px_48px_-24px_rgba(11,13,16,.25)]">
          <div className="flex items-center gap-3 lg:hidden">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand text-white">
              <Building2 size={26} aria-hidden="true" />
            </span>
            <p className="text-2xl"><span className="font-semibold">Pagos </span><span className="font-display font-semibold">Castillo</span></p>
          </div>
          <h1 className="mt-5 text-3xl font-bold lg:mt-0">Ingresa tu PIN</h1>
          <p className="mt-1 text-center text-suave">Código personal de 4 dígitos</p>

          <div className={`mt-6 flex gap-4 ${error ? 'sacudir' : ''}`} role="img" aria-label={`${pin.length} de 4 dígitos ingresados`}>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={`h-4 w-4 rounded-full border-2 transition-[background-color,border-color,transform] duration-150 ease-salida ${error ? 'border-[#c8372a] bg-[#c8372a]' : i < pin.length ? 'scale-110 border-brand bg-brand' : 'border-borde-fuerte bg-transparent'}`} />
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
