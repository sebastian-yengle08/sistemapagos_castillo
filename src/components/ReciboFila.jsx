import { Link, useLocation } from 'react-router-dom'
import { Zap, Truck, Landmark, FileText, ChevronRight } from 'lucide-react'
import { Insignia } from './ui'
import { estadoVisible } from '../utils/estado'
import { diasEntre, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

const ICONOS = { Servicio: Zap, Proveedor: Truck, Impuesto: FileText, Préstamo: Landmark }
export const iconoDeTipo = (tipo) => ICONOS[tipo] ?? FileText

// Franja de color a la izquierda: el estado se ve de lejos, pero siempre va acompañado de su palabra
const BARRA = { Pendiente: 'bg-[#d9921c]', Vencido: 'bg-[#c8372a]', Pagado: 'bg-[#2f8a4f]' }

/** "Vence mañana", "Venció hace 3 días"… en vez de solo una fecha. */
function cuando(estado, dias, fecha) {
  if (estado === 'Pagado') return 'Pagado'
  if (estado === 'Vencido') return `Venció hace ${-dias} ${-dias === 1 ? 'día' : 'días'}`
  if (dias === 0) return 'Vence hoy'
  if (dias === 1) return 'Vence mañana'
  if (dias <= 7) return `Vence en ${dias} días`
  return `Vence el ${formatoFecha(fecha)}`
}

/** Cuenta regresiva: la cifra grande que se lee de lejos (días que faltan o de atraso). */
function Cuenta({ estado, dias }) {
  const vencido = estado === 'Vencido'
  const hoy = dias === 0
  const cifra = hoy ? 'HOY' : Math.abs(dias)
  const rotulo = hoy ? 'vence' : vencido ? (dias === -1 ? 'día de atraso' : 'días de atraso') : dias === 1 ? 'día' : 'días'
  return (
    <span className={`relative flex w-[3.8rem] shrink-0 flex-col items-center justify-center self-stretch px-1 text-center sm:w-[5.4rem] ${vencido ? 'bg-venc-tx text-white' : hoy ? 'bg-obra text-brand' : 'bg-sup3 text-tinta'}`}>
      {vencido && <span className="peligro-fino absolute inset-x-0 top-0 h-1.5 opacity-60" aria-hidden="true" />}
      <span className="font-display text-[2.1rem] font-extrabold leading-none sm:text-[2.5rem]">{cifra}</span>
      <span className="mt-0.5 text-[0.62rem] font-bold uppercase leading-tight tracking-[0.06em]">{rotulo}</span>
    </span>
  )
}

/**
 * Fila de una deuda, como un talón de obra: cuenta regresiva a la izquierda, empresa y código, monto y sello.
 * indice: posición en la lista; si se da, entra con un pequeño escalonado (solo la primera vez que se ve la pantalla).
 */
export default function ReciboFila({ recibo, hoy, indice }) {
  const { pathname } = useLocation()
  const estado = estadoVisible(recibo, hoy)
  const Icono = iconoDeTipo(recibo.tipo)
  const dias = diasEntre(hoy, recibo.fechaLimite)
  return (
    <Link
      to={`/recibos/${recibo.id}`}
      state={{ origen: pathname }}
      style={indice != null ? { '--i': indice } : undefined}
      className={`press press-suave relative flex items-stretch overflow-hidden rounded-[4px] border bg-sup hover:bg-white ${estado === 'Vencido' ? 'border-venc-tx' : 'border-borde-fuerte'} ${indice != null ? 'entra' : ''}`}
    >
      <Cuenta estado={estado} dias={dias} />
      <span className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 pr-2.5 sm:pl-5 sm:pr-4">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 text-suave">
            <Icono size={14} aria-hidden="true" />
            <span className="truncate text-[0.72rem] font-semibold uppercase tracking-[0.06em]">{recibo.tipo}</span>
          </span>
          <span className="block truncate text-[1.05rem] font-bold leading-snug">{recibo.empresa}</span>
          <span className="block truncate font-mono text-[0.72rem] leading-snug text-terc">{cuando(estado, dias, recibo.fechaLimite)} · {recibo.codigo}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className="font-display text-[1.3rem] font-bold leading-none sm:text-[1.6rem]">{formatoSoles(recibo.monto)}</span>
          <Insignia estado={estado} />
        </span>
        <ChevronRight size={18} className="hidden shrink-0 text-terc sm:block" aria-hidden="true" />
      </span>
    </Link>
  )
}
