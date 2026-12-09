// Piezas visuales básicas reutilizables: botones, chips, insignias, ventanas, etc.
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Check, AlertCircle, X } from 'lucide-react'

/** Botón. variante: primario | secundario | peligro. Mínimo 48 px de alto. */
export function Boton({ variante = 'secundario', className = '', grande, children, ...props }) {
  const base = 'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-all min-h-12 px-5 active:scale-[0.98] '
  const v = {
    primario: 'bg-brand text-white shadow-sm hover:brightness-110',
    secundario: 'bg-slate-900/[.05] text-tinta border border-borde hover:bg-slate-900/10',
    peligro: 'bg-venc-tx text-white hover:brightness-110',
  }[variante]
  return (
    <button type="button" className={`${base}${v} ${grande ? 'min-h-14 text-lg w-full' : ''} ${className}`} {...props}>
      {children}
    </button>
  )
}

const ESTILOS_ESTADO = {
  Pendiente: { cls: 'bg-pend-bg text-pend-tx border-pend-bd', dot: 'bg-[#f59e0b]' },
  Pagado: { cls: 'bg-pag-bg text-pag-tx border-pag-bd', dot: 'bg-[#16a34a]' },
  Vencido: { cls: 'bg-venc-bg text-venc-tx border-venc-bd', dot: 'bg-[#dc2626]' },
}

/** Insignia de estado: color + punto + palabra. */
export function Insignia({ estado }) {
  const s = ESTILOS_ESTADO[estado]
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-sm font-semibold ${s.cls}`}>
      <span className={`h-2 w-2 rounded-full ${s.dot}`} aria-hidden="true" />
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
      className={`inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 text-base transition-colors ${
        activo ? 'border-[1.5px] border-brand bg-brand/15 font-bold text-brand' : 'border border-borde bg-slate-900/[.04] text-tinta hover:bg-slate-900/10'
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
      <label htmlFor={id} className="mb-1.5 block text-base font-semibold">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1 text-sm text-suave">{ayuda}</p>}
      {error && (
        <p role="alert" className="mt-1 flex items-center gap-1 text-sm font-semibold text-venc-tx">
          <AlertCircle size={16} aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  )
}

export const claseInput = (error) =>
  `h-12 w-full rounded-xl border bg-sup px-4 text-base text-tinta outline-none transition placeholder:text-terc focus:border-brand focus:ring-4 focus:ring-brand/25 ${
    error ? 'border-venc-tx' : 'border-slate-300'
  }`

/** Ventana: centrada en escritorio, hoja inferior en celular. */
export function Ventana({ abierta, onCerrar, titulo, children, ancho = 'max-w-lg', lateral = false }) {
  const contenedor = useRef(null)
  const cerrarActual = useRef(onCerrar)
  cerrarActual.current = onCerrar
  useEffect(() => {
    if (!abierta) return
    const previo = document.activeElement
    const overflowAnterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const elementos = () => [...(contenedor.current?.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])') || [])]
      .filter((elemento) => elemento.getClientRects().length > 0)
    const inicial = requestAnimationFrame(() => (elementos()[0] || contenedor.current)?.focus())
    const alTecla = (e) => {
      if (e.key === 'Escape') cerrarActual.current?.()
      if (e.key !== 'Tab') return
      const disponibles = elementos()
      if (!disponibles.length) {
        e.preventDefault()
        contenedor.current?.focus()
        return
      }
      const primero = disponibles[0]
      const ultimo = disponibles[disponibles.length - 1]
      if (e.shiftKey && (document.activeElement === primero || !contenedor.current?.contains(document.activeElement))) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && (document.activeElement === ultimo || !contenedor.current?.contains(document.activeElement))) {
        e.preventDefault()
        primero.focus()
      }
    }
    window.addEventListener('keydown', alTecla)
    return () => {
      cancelAnimationFrame(inicial)
      window.removeEventListener('keydown', alTecla)
      document.body.style.overflow = overflowAnterior
      if (previo?.isConnected) previo.focus()
    }
  }, [abierta])
  if (!abierta) return null
  return createPortal(
    <div className={`modal-overlay fixed inset-0 flex items-end justify-center bg-slate-900/45 ${lateral ? 'drawer-overlay' : 'sm:items-center sm:p-4'}`} onMouseDown={(e) => e.target === e.currentTarget && onCerrar?.()}>
      <div ref={contenedor} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className={`subir max-h-[92vh] w-full ${ancho} overflow-y-auto rounded-t-[28px] border border-slate-300 bg-sup2 p-5 shadow-[0_24px_64px_-12px_rgba(15,23,42,.35)] ${lateral ? 'drawer-panel' : 'sm:rounded-[28px] sm:p-6'}`}>
        {onCerrar && (
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="float-right -mr-1 -mt-1 rounded-full p-2 text-suave hover:bg-slate-900/10">
            <X size={22} />
          </button>
        )}
        {children}
      </div>
    </div>, document.body
  )
}

/** Estado vacío amable. */
export function Vacio({ icono: Icono, titulo, texto, children }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-900/[.03] px-6 py-10 text-center">
      {Icono && (
        <span className="mb-1 grid h-14 w-14 place-items-center rounded-full bg-brand/10 text-brand">
          <Icono size={28} aria-hidden="true" />
        </span>
      )}
      <p className="text-lg font-bold">{titulo}</p>
      {texto && <p className="max-w-xs text-suave">{texto}</p>}
      {children}
    </div>
  )
}

export function Tarjeta({ className = '', children, ...p }) {
  return (
    <div className={`rounded-2xl border border-borde bg-sup shadow-[0_1px_3px_rgba(15,23,42,.06),0_1px_2px_rgba(15,23,42,.04)] ${className}`} {...p}>
      {children}
    </div>
  )
}
