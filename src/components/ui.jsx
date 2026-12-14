// Piezas visuales reutilizables del sistema de diseño (etapa 2.1).
// Todas leen los tokens de index.css, por lo que funcionan igual en tema claro y oscuro.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, AlertCircle, X, ChevronDown } from 'lucide-react'

const VARIANTES_BOTON = {
  primario: 'btn-primary',
  secundario: 'btn-secondary',
  fantasma: 'btn-ghost',
  peligro: 'btn-danger',
  destructive: 'btn-destructive',
  activar: 'btn-activate',
  primary: 'btn-primary', secondary: 'btn-secondary', ghost: 'btn-ghost',
}

/** Clases de botón para usarlas también en enlaces (<Link className={claseBoton('primario')}>). */
export const claseBoton = (variante = 'secundario', { grande = false, className = '' } = {}) =>
  `btn ${VARIANTES_BOTON[variante] ?? VARIANTES_BOTON.secundario}${grande ? ' btn-lg' : ''}${className ? ` ${className}` : ''}`

/** Botón. variante: primario | secundario | fantasma | peligro. Mínimo 48 px de alto. */
export function Boton({ variante = 'secundario', className = '', grande, children, ...props }) {
  return (
    <button type="button" className={claseBoton(variante, { grande, className })} {...props}>
      {children}
    </button>
  )
}

/** Encabezado de página: antetítulo, título, descripción y acciones. */
export function EncabezadoPagina({ antetitulo, titulo, texto, children, className = '' }) {
  return (
    <header className={`page-heading ${className}`}>
      <div>
        {antetitulo && <p className="eyebrow">{antetitulo}</p>}
        <h1 className="page-title">{titulo}</h1>
        {texto && <p className="page-subtitle">{texto}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </header>
  )
}

/**
 * Tonos semánticos compartidos. El color solo aparece cuando comunica algo:
 * pendiente (neutro), vence hoy (ámbar), vencido (rojo), pagado (verde), en proceso (azul).
 */
export const TONOS = {
  neutro: { cls: 'bg-sup3 text-suave border-borde', dot: 'bg-terc' },
  pend: { cls: 'bg-pend-bg text-pend-tx border-pend-bd', dot: 'bg-pend-dot' },
  venc: { cls: 'bg-venc-bg text-venc-tx border-venc-bd', dot: 'bg-venc-dot' },
  pag: { cls: 'bg-pag-bg text-pag-tx border-pag-bd', dot: 'bg-pag-dot' },
  info: { cls: 'bg-info-bg text-info-tx border-info-bd', dot: 'bg-info-dot' },
}

const TONO_DE_ESTADO = {
  Pendiente: 'neutro',
  'Vence hoy': 'pend',
  'Vence pronto': 'pend',
  Vencido: 'venc',
  Vencida: 'venc',
  Pagado: 'pag',
  Pagada: 'pag',
  'Pago en procesamiento': 'info',
  'Fondos reservados': 'info',
  'Reserva vencida': 'venc',
  'Pago por verificar': 'pend',
}

/** Tono semántico de un estado de obligación. */
export const tonoDeEstado = (estado) => TONOS[TONO_DE_ESTADO[estado] ?? 'neutro']

/** Insignia de estado: color + punto + palabra (nunca solo color). */
export function Insignia({ estado, tono, tamano = 'md', className = '' }) {
  const s = tono && TONOS[tono] ? TONOS[tono] : tonoDeEstado(estado)
  const medida = tamano === 'sm' ? 'gap-1.5 px-2.5 py-0.5 text-xs' : 'gap-1.5 px-3 py-0.5 text-sm'
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full border font-semibold ${medida} ${s.cls} ${className}`}>
      <span className={`h-2 w-2 shrink-0 rounded-full ${s.dot}`} aria-hidden="true" />
      {estado}
    </span>
  )
}

/** Indicador financiero o de conteo. destacado: tarjeta protagonista con profundidad azul. */
export function Indicador({ etiqueta, valor, nota, tono, destacado = false, variante = destacado ? 'principal' : 'secundario', indice = 0, className = '' }) {
  return (
    <div className={`kpi surface reveal ${variante === 'principal' ? 'kpi-featured' : 'kpi-secondary'} ${className}`} style={{ '--i': indice }} data-tono={tono}>
      <p className="kpi-label">
        {tono && <span className="kpi-dot" aria-hidden="true" />}
        {etiqueta}
      </p>
      <p className="kpi-value">{valor}</p>
      {nota && <p className="kpi-note">{nota}</p>}
    </div>
  )
}

/** Control segmentado (filtros excluyentes). opciones: [{ valor, etiqueta, cantidad? }] */
export function Segmentado({ opciones, valor, onCambio, etiqueta, className = '' }) {
  return (
    <div className={`segmented ${className}`} role="group" aria-label={etiqueta}>
      {opciones.map((opcion) => (
        <button key={opcion.valor} type="button" aria-pressed={valor === opcion.valor} onClick={() => onCambio(opcion.valor)}>
          {opcion.etiqueta}
          {opcion.cantidad !== undefined && <span className="segmented-count">{opcion.cantidad}</span>}
        </button>
      ))}
    </div>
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
      className={`chip inline-flex min-h-12 items-center gap-1.5 rounded-full px-4 text-base ${
        activo ? 'border-[1.5px] border-brand bg-brand-soft font-bold text-brand-tx' : 'border border-borde bg-sup text-tinta hover:bg-sup3'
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
    <div className="field">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold text-tinta">
        {etiqueta}
      </label>
      {children}
      {ayuda && !error && <p className="mt-1.5 text-sm text-suave">{ayuda}</p>}
      {error && (
        <p role="alert" className="field-error mt-1.5 flex items-center gap-1 text-sm font-semibold text-venc-tx">
          <AlertCircle size={16} aria-hidden="true" /> {error}
        </p>
      )}
    </div>
  )
}

export const claseInput = (error) =>
  `input-control h-12 w-full rounded-xl border bg-sup px-4 text-base text-tinta outline-none placeholder:text-terc focus:border-brand focus:ring-4 focus:ring-brand/20 ${
    error ? 'border-venc-tx' : 'border-borde-fuerte hover:border-terc'
  }`

/** Selector nativo con la apariencia del sistema y flecha propia. */
export function Selector({ error, className = '', children, ...props }) {
  return (
    <span className={`select-wrap ${className}`}>
      <select className={`${claseInput(error)} appearance-none pr-10`} {...props}>
        {children}
      </select>
      <ChevronDown size={18} className="select-arrow" aria-hidden="true" />
    </span>
  )
}

/** Interruptor accesible (checkbox con rol switch). */
export function Interruptor({ checked, onChange, children, className = '', disabled = false }) {
  return (
    <label className={`switch ${disabled ? 'is-disabled' : ''} ${className}`}>
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" aria-hidden="true"><span className="switch-thumb" /></span>
      <span className="switch-label">{children}</span>
    </label>
  )
}

const DURACION_SALIDA = 220
const prefiereMenosMovimiento = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Mantiene montado un panel durante su animación de salida.
 * Devuelve [montado, saliendo]. Con movimiento reducido se desmonta de inmediato.
 */
export function usePresencia(abierto, duracion = DURACION_SALIDA) {
  const [montado, setMontado] = useState(abierto)
  const [saliendo, setSaliendo] = useState(false)
  useEffect(() => {
    if (abierto) {
      setMontado(true)
      setSaliendo(false)
      return undefined
    }
    if (prefiereMenosMovimiento()) {
      setMontado(false)
      setSaliendo(false)
      return undefined
    }
    setSaliendo(true)
    const t = window.setTimeout(() => {
      setMontado(false)
      setSaliendo(false)
    }, duracion)
    return () => window.clearTimeout(t)
  }, [abierto, duracion])
  return [montado || abierto, saliendo && !abierto]
}

/** Ventana: centrada en escritorio, hoja inferior en celular. alto: clase de altura máxima del panel. */
export function Ventana({ abierta, onCerrar, titulo, children, ancho = 'max-w-lg', lateral = false, alto = 'max-h-[92vh]', className = '' }) {
  const contenedor = useRef(null)
  const cerrarActual = useRef(onCerrar)
  cerrarActual.current = onCerrar
  const [montada, saliendo] = usePresencia(abierta)
  // Durante la salida se muestra el último contenido para que la hoja no se vacíe mientras se va.
  const ultimoContenido = useRef(children)
  if (abierta) ultimoContenido.current = children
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
  if (!montada) return null
  return createPortal(
    <div className={`modal-overlay fixed inset-0 flex items-end justify-center ${lateral ? 'drawer-overlay' : 'sm:items-center sm:p-4'} ${saliendo ? 'is-leaving' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && onCerrar?.()}>
      <div ref={contenedor} tabIndex={-1} role="dialog" aria-modal="true" aria-label={titulo} className={`sheet-panel subir ${alto} w-full ${ancho} overflow-y-auto overscroll-contain rounded-t-[28px] border border-borde bg-sup2 p-5 shadow-[var(--pc-shadow-overlay)] ${lateral ? 'drawer-panel' : 'sm:rounded-[28px] sm:p-6'} ${className}`}>
        <span className="sheet-grabber" aria-hidden="true" />
        {onCerrar && (
          <button type="button" onClick={onCerrar} aria-label="Cerrar" className="float-right -mr-1 -mt-1 rounded-full p-2 text-suave transition-colors hover:bg-sup3 hover:text-tinta">
            <X size={22} />
          </button>
        )}
        {abierta ? children : ultimoContenido.current}
      </div>
    </div>, document.body
  )
}

/** Estado vacío amable. */
export function Vacio({ icono: Icono, titulo, texto, children, compacto = false }) {
  return (
    <div className={`empty-state flex flex-col items-center gap-2 rounded-2xl border border-dashed border-borde-fuerte bg-sup3/60 text-center ${compacto ? 'px-5 py-7' : 'px-6 py-10'}`}>
      {Icono && (
        <span className="mb-1 grid h-12 w-12 place-items-center rounded-2xl bg-brand-soft text-brand-tx">
          <Icono size={24} aria-hidden="true" />
        </span>
      )}
      <p className="font-display text-lg font-bold text-tinta">{titulo}</p>
      {texto && <p className="max-w-xs text-sm text-suave">{texto}</p>}
      {children}
    </div>
  )
}

/** Superficie base para tarjetas. Los paneles principales usan la clase .panel. */
export function Tarjeta({ className = '', children, ...p }) {
  return (
    <div className={`surface ${className}`} {...p}>
      {children}
    </div>
  )
}
