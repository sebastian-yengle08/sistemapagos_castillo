import { Link } from 'react-router-dom'
import { hoyISO, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

export const sum = (list) => list.reduce((a, r) => a + Number(r.monto || 0), 0)
export const tituloMes = (mes) =>
  new Intl.DateTimeFormat('es-PE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${mes}-01T12:00:00Z`))
export const campo = 'block mb-1 font-semibold'

export function estadoDeuda(r, hoy = hoyISO()) {
  if (r.transaccion?.estado === 'Procesando') return 'Pago en procesamiento'
  if (r.fechaLimite < hoy) return 'Vencida'
  if (r.fechaLimite === hoy) return 'Vence hoy'
  return 'Pendiente'
}

export function Encabezado({ titulo, texto, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-3xl font-bold">{titulo}</h1>
        {texto && <p className="mt-1 text-suave">{texto}</p>}
      </div>
      {children}
    </div>
  )
}
export function Fila({ r }) {
  const estado = estadoDeuda(r)
  const colores = {
    Vencida: 'text-venc-tx',
    'Vence hoy': 'text-pend-tx',
    Pendiente: 'text-brand',
    'Pago en procesamiento': 'text-purple-700',
  }
  return (
    <Link
      to={`/recibos/${r.id}`}
      className="flex flex-wrap items-center justify-between gap-3 border-b border-borde px-4 py-4 last:border-0 hover:bg-slate-50"
    >
      <div>
        <strong>{r.empresa}</strong>
        <p className="text-sm text-suave">
          {r.tipo}
          {r.titular && ` · ${r.titular}`} · Vence {formatoFecha(r.fechaLimite)}
        </p>
      </div>
      <div className="text-right">
        <strong>{formatoSoles(r.monto)}</strong>
        <p className={`text-sm font-semibold ${colores[estado]}`}>{estado}</p>
      </div>
    </Link>
  )
}
