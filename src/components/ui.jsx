// Piezas visuales básicas reutilizables: botones, chips, sellos de estado, ventanas, etc.
import { useEffect, useState } from 'react'
import { Check, AlertCircle, X } from 'lucide-react'

/** Botón. variante: primario | secundario | peligro | fantasma. Mínimo 48 px de alto en celular, 44 en escritorio. */
export function Boton({ variante = 'secundario', className = '', grande, children, ...props }) {
  const base = 'press inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-[0.95rem] font-semibold sm:min-h-11 '
  const v = {
    primario: 'bg-brand text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(11,13,16,.3)] hover:bg-brand-dark',
    secundario: 'border border-borde-fuerte bg-sup text-tinta hover:bg-sup3',
    peligro: 'bg-venc-tx text-white hover:brightness-110',
    fantasma: 'text-suave hover:bg-tinta/5 hover:text-tinta',
  }[variante]
  return (
    <button type="button" className={`${base}${v} ${grande ? 'min-h-14 w-full text-base sm:min-h-14' : ''} ${className}`} {...props}>
      {children}
    </button>
  )
}

const ESTILOS_ESTADO = {
  Pendiente: { cls: 'bg-pend-bg text-pend-tx border-pend-bd', dot: 'bg-[#d9921c]' },
  Pagado: { cls: 'bg-pag-bg text-pag-tx border-pag-bd', dot: 'bg-[#2f8a4f]' },
  Vencido: { cls: 'bg-venc-bg text-venc-tx border-venc-bd', dot: 'bg-[#c8372a]' },
}

/** Sello de estado: color + punto + palabra en mayúsculas pequeñas. */
export function Insignia({ estado }) {
  const s = ESTILOS_ESTADO[estado]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[0.7rem] font-bold uppercase tracking-[0.07em] ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
      {estado}
    </span>
  )
}

/** Chip seleccionable (tipo de recibo, medio de pago). */
export function Chip({ activo, onClick, children, nota }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={!!activo}
      onClick={onClick}
      className={`press inline-flex min-h-12 items-center gap-1.5 rounded-xl px-4 text-base sm:min-h-11 ${
        activo ? 'border border-brand bg-brand/10 font-semibold text-tinta ring-1 ring-brand' : 'border border-borde-fuerte bg-sup text-tinta hover:bg-sup3'
      }`}
    >
      {activo && <Check size={18} aria-hidden="true" />}
      <span className="flex flex-col items-start leading-tight">
        {children}
        {nota && <span className="text-xs font-semibold text-pag-tx">{nota}</span>}
      </span>
    </button>
  )
}

/** Campo de formulario con etiqueta y mensaje de error. */
export function Campo({ etiqueta, id, error, ayuda, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[0.9rem] font-semibold text-tinta">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1.5 text-sm text-suave">{ayuda}</p>}
      {error && (
        <p role="alert" className="mt-1.5 flex items-center gap-1.5 text-sm font-semibold text-venc-tx">
          <AlertCircle size={16} aria-hidden="true" className="shrink-0" /> {error}
        </p>
      )}
    </div>
  )
}

export const claseInput = (error) =>
  `h-12 w-full rounded-xl border bg-sup px-4 text-base text-tinta outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-terc focus:border-brand focus:ring-4 focus:ring-brand/15 ${
    error ? 'border-venc-tx' : 'border-borde-fuerte'
  }`

/**
 * Ventana: hoja inferior en celular, centrada en escritorio. Entra con una animación y sale con otra más
 * corta (la salida es la respuesta del sistema: tiene que ser ágil).
 */
export function Ventana({ abierta, onCerrar, titulo, children, ancho = 'max-w-lg' }) {
  const [montada, setMontada] = useState(abierta)
  const [saliendo, setSaliendo] = useState(false)

  useEffect(() => {
    if (abierta) {
      setMontada(true)
      setSaliendo(false)
      return undefined
    }
    if (!montada) return undefined
    setSaliendo(true)
    const t = setTimeout(() => {
      setMontada(false)
      setSaliendo(false)
    }, 160)
    return () => clearTimeout(t)
  }, [abierta]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!abierta) return undefined
    const alTecla = (e) => e.key === 'Escape' && onCerrar?.()
    window.addEventListener('keydown', alTecla)
    return () => window.removeEventListener('keydown', alTecla)
  }, [abierta, onCerrar])

  if (!montada && !abierta) return null
  const marca = saliendo ? { 'data-saliendo': '' } : {}
  return (
    <div
      className="velo fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onCerrar?.()}
      {...marca}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className={`hoja max-h-[92vh] w-full ${ancho} overflow-y-auto rounded-t-3xl border border-borde bg-sup2 p-5 shadow-[0_24px_60px_-16px_rgba(11,13,16,.4)] sm:rounded-3xl sm:p-6`}
        {...marca}
      >
        <span className="mx-auto -mt-1 mb-3 block h-1 w-10 rounded-full bg-borde-fuerte sm:hidden" aria-hidden="true" />
        {onCerrar && (
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="press float-right -mr-1 -mt-1 rounded-full p-2 text-suave hover:bg-tinta/5 hover:text-tinta">
            <X size={22} />
          </button>
        )}
        {children}
      </div>
    </div>
  )
}

/** Estado vacío amable. */
export function Vacio({ icono: Icono, titulo, texto, children }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-borde bg-sup/60 px-6 py-10 text-center">
      {Icono && (
        <span className="mb-1 grid h-14 w-14 place-items-center rounded-2xl bg-tinta/10 text-tinta">
          <Icono size={26} aria-hidden="true" />
        </span>
      )}
      <p className="font-display text-xl font-semibold">{titulo}</p>
      {texto && <p className="max-w-xs text-suave">{texto}</p>}
      {children}
    </div>
  )
}

export function Tarjeta({ className = '', children, ...p }) {
  return (
    <div className={`rounded-2xl border border-borde bg-sup shadow-[0_1px_0_rgba(11,13,16,.03),0_2px_8px_-3px_rgba(11,13,16,.07)] ${className}`} {...p}>
      {children}
    </div>
  )
}
