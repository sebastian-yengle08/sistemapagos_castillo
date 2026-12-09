// Piezas visuales básicas reutilizables: botones, chips, sellos de estado, ventanas, etc.
import { useEffect, useState } from 'react'
import { Check, AlertCircle, X } from 'lucide-react'

/** Botón. variante: primario | secundario | peligro | fantasma. Mínimo 48 px de alto en celular, 44 en escritorio. */
export function Boton({ variante = 'secundario', className = '', grande, children, ...props }) {
  const base = 'press inline-flex min-h-12 items-center justify-center gap-2 px-5 text-[0.95rem] font-medium sm:min-h-11 '
  const v = {
    primario: 'bg-brand text-sobre-brasa hover:bg-brand-dark',
    secundario: 'border border-campo bg-transparent text-tinta hover:border-tinta',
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
    <span className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-bold uppercase tracking-[0.07em] ${s.cls}`}>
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
      className={`press inline-flex min-h-12 items-center gap-1.5 px-4 text-base sm:min-h-11 ${
        activo ? 'border border-tinta bg-tinta/10 text-tinta' : 'border border-campo bg-transparent text-tinta hover:border-tinta'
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
  `h-12 w-full border bg-transparent px-4 text-base text-tinta outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-terc focus:border-tinta ${
    error ? 'border-venc-tx' : 'border-campo'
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
        className={`hoja max-h-[92vh] w-full ${ancho} overflow-y-auto border border-regla-fria bg-sup2 p-5 sm:p-8`}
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
    <div className="flex flex-col items-start gap-2 border-t border-regla-fria/60 py-14 sm:py-20 lg:ml-[14%]">
      {Icono && (
        <span className="mb-3 text-terc">
          <Icono size={26} aria-hidden="true" />
        </span>
      )}
      <p className="text-[1.6rem] leading-tight sm:text-[2.4rem]">{titulo}</p>
      {texto && <p className="max-w-md text-[1.05rem] text-suave sm:text-[1.25rem]">{texto}</p>}
      {children}
    </div>
  )
}

export function Tarjeta({ className = '', children, ...p }) {
  return (
    <div className={`border-y border-regla-fria/60 bg-transparent ${className}`} {...p}>
      {children}
    </div>
  )
}
