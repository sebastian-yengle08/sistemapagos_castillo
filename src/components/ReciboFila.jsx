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

/**
 * Fila de una deuda: empresa, código (en mono), cuándo vence, monto y sello de estado. Al tocarla abre el detalle.
 * indice: posición en la lista; si se da, la fila entra con un pequeño escalonado (solo la primera vez que se ve la pantalla).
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
      className={`press press-suave relative flex items-center gap-3 overflow-hidden rounded-2xl border bg-sup py-3 pl-5 pr-3 shadow-[0_1px_0_rgba(11,13,16,.03)] hover:bg-sup3 sm:gap-4 sm:py-3.5 sm:pl-6 sm:pr-4 ${
        estado === 'Vencido' ? 'border-venc-bd' : 'border-borde'
      } ${indice != null ? 'entra' : ''}`}
    >
      <span className={`absolute inset-y-0 left-0 w-1.5 ${BARRA[estado]}`} aria-hidden="true" />
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-sup3 text-suave">
        <Icono size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold leading-snug">{recibo.empresa}</span>
        <span className={`block truncate text-[0.82rem] leading-snug ${estado === 'Vencido' ? 'font-semibold text-venc-tx' : 'text-suave'}`}>{cuando(estado, dias, recibo.fechaLimite)}</span>
        <span className="block truncate font-mono text-[0.72rem] leading-snug text-terc">{recibo.codigo}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="text-[1.02rem] font-semibold">{formatoSoles(recibo.monto)}</span>
        <Insignia estado={estado} />
      </span>
      <ChevronRight size={18} className="hidden shrink-0 text-terc sm:block" aria-hidden="true" />
    </Link>
  )
}
