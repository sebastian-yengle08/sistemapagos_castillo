import { estadoVisible } from '../utils/estado'
import { hoyISO } from '../utils/fechas'
import { transaccionDirecta } from '../pagoDirecto/fases'

export const sum = (list) => list.reduce((a, r) => a + Number(r.monto || 0), 0)
export const tituloMes = (mes) =>
  new Intl.DateTimeFormat('es-PE', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${mes}-01T12:00:00Z`))
export const campo = 'block mb-1 font-semibold'

export function estadoDeuda(r, hoy = hoyISO()) {
  const directa = transaccionDirecta(r)
  if (directa?.fase === 'autorizada') return 'Fondos reservados'
  if (directa?.fase === 'vencida') return 'Reserva vencida'
  if (directa?.fase === 'incierta') return 'Pago por verificar'
  if (r.transaccion?.estado === 'Procesando') return 'Pago en procesamiento'
  const estado = estadoVisible(r, hoy)
  return estado === 'Vencido' ? 'Vencida' : estado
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
