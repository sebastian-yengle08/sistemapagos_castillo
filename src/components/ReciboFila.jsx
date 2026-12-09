import { Link, useLocation } from 'react-router-dom'
import { Zap, Truck, Landmark, FileText } from 'lucide-react'
import { Insignia } from './ui'
import { estadoVisible } from '../utils/estado'
import { diasEntre, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

const ICONOS = { Servicio: Zap, Proveedor: Truck, Impuesto: FileText, Préstamo: Landmark }
export const iconoDeTipo = (tipo) => ICONOS[tipo] ?? FileText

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
 * Fila de una deuda, sin tarjeta: solo una línea fina debajo. A la izquierda la cifra grande (días que faltan
 * o de atraso), en el centro la empresa y a la derecha el monto con su estado. Al pasar el cursor la línea se aclara.
 * indice: posición en la lista; si se da, entra con un pequeño escalonado (solo la primera vez que se ve la pantalla).
 */
export default function ReciboFila({ recibo, hoy, indice }) {
  const { pathname } = useLocation()
  const estado = estadoVisible(recibo, hoy)
  const Icono = iconoDeTipo(recibo.tipo)
  const dias = diasEntre(hoy, recibo.fechaLimite)
  const hoyMismo = estado !== 'Vencido' && dias === 0
  const cifra = hoyMismo ? 'Hoy' : Math.abs(dias)
  const rotulo = hoyMismo ? 'vence' : estado === 'Vencido' ? (dias === -1 ? 'día de atraso' : 'días de atraso') : dias === 1 ? 'día' : 'días'
  return (
    <Link
      to={`/recibos/${recibo.id}`}
      state={{ origen: pathname }}
      style={indice != null ? { '--i': indice } : undefined}
      className={`press press-suave group grid grid-cols-[4.2rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-regla-fria/60 py-5 hover:border-tinta sm:grid-cols-[8.5rem_minmax(0,1fr)_auto] sm:gap-x-8 sm:py-7 ${indice != null ? 'entra' : ''}`}
    >
      <span className="flex flex-col">
        <span className={`text-[2.4rem] leading-none tracking-[-0.02em] sm:text-[4rem] ${estado === 'Vencido' ? 'text-venc-tx' : 'text-tinta'}`}>{cifra}</span>
        <span className="mt-1.5 text-xs leading-tight text-terc">{rotulo}</span>
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-terc">
          <Icono size={14} aria-hidden="true" />
          <span className="truncate text-xs uppercase tracking-[0.08em]">{recibo.tipo}</span>
        </span>
        <span className="mt-1 line-clamp-2 text-[1.2rem] leading-tight sm:text-[1.75rem]">{recibo.empresa}</span>
        <span className="mt-1 block truncate font-mono text-xs text-terc">{cuando(estado, dias, recibo.fechaLimite)} · {recibo.codigo}</span>
      </span>
      <span className="flex flex-col items-end gap-2">
        <span className="text-[1.15rem] tracking-tight sm:text-[1.9rem]">{formatoSoles(recibo.monto)}</span>
        <Insignia estado={estado} />
      </span>
    </Link>
  )
}
