// Préstamos: un titular con el saldo total y, debajo, un renglón por préstamo con su "regla de cuotas":
// una franja con una marca por cuota (llena = pagada, roja = vencida, tenue = por pagar).
import { Link } from 'react-router-dom'
import { Landmark } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { resumenPrestamo } from '../data/store'
import { Vacio } from '../components/ui'
import { Cristal } from '../components/Cristal'
import { estadoVisible } from '../utils/estado'
import { formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

/** Franja de cuotas: una marca por cuota, en el orden del préstamo. */
export function ReglaCuotas({ cuotas, hoy, alta }) {
  return (
    <div className={`flex gap-[3px] ${alta ? 'h-10' : 'h-4'}`} role="img" aria-label={`${cuotas.filter((c) => c.estado === 'Pagado').length} de ${cuotas.length} cuotas pagadas`}>
      {cuotas.map((c) => {
        const e = estadoVisible(c, hoy)
        return <span key={c.id} className={`min-w-px flex-1 ${e === 'Pagado' ? 'bg-tinta' : e === 'Vencido' ? 'bg-venc-tx' : 'bg-tinta/20'}`} />
      })}
    </div>
  )
}

export default function PrestamosPage() {
  const { prestamos, recibos } = useDatos()
  const { perfil } = useAuth()
  const hoy = hoyISO()
  const resumenes = prestamos.map((p) => ({ p, s: resumenPrestamo(p, recibos) }))
  const saldoTotal = resumenes.reduce((t, { s }) => t + s.saldo, 0)
  const proxima = resumenes.filter(({ s }) => s.proximo).sort((a, b) => (a.s.proximo < b.s.proximo ? -1 : 1))[0]
  const n = prestamos.length

  return (
    <div>
      <section aria-label="Resumen" className="relative pb-16 pt-10 sm:pb-24 sm:pt-16">
        <Cristal className="absolute -right-10 top-4 w-[11rem] opacity-70 sm:right-[4%] sm:w-[16rem]" />
        <div className="relative lg:pl-[14%]">
          <h1 className="text-[clamp(2.9rem,9.4vw,8.5rem)] tracking-[-0.02em]">
            <span className="linea" style={{ '--l': 0 }}><span>{n === 0 ? 'Sin préstamos' : `${n} ${n === 1 ? 'préstamo' : 'préstamos'}`}</span></span>
            <span className="linea" style={{ '--l': 1 }}><span>{n === 0 ? 'registrados' : formatoSoles(saldoTotal)}</span></span>
          </h1>
        </div>
        <div className="cuenta relative mt-8 max-w-[34rem] text-[1.15rem] leading-[1.25] tracking-[-0.01em] sm:text-[1.6rem] lg:ml-[50%]" style={{ animationDelay: '300ms' }}>
          {n === 0 ? (
            <p>{perfil === 'asistente' ? 'Registra un préstamo y cada cuota aparecerá como un recibo por pagar.' : 'Cuando el asistente registre un préstamo, aparecerá aquí.'}</p>
          ) : (
            <p>
              Es lo que falta pagar en total.
              {proxima && <> La próxima cuota es de {proxima.p.entidad}, el {formatoFecha(proxima.s.proximo)}.</>}
            </p>
          )}
          {perfil === 'asistente' && (
            <p className="mt-4">
              <Link to="/prestamos/nuevo" className="border-b border-tinta hover:text-suave">registrar un préstamo</Link>
            </p>
          )}
        </div>
      </section>

      {n === 0 ? (
        <Vacio icono={Landmark} titulo="Aún no hay préstamos" texto="Aquí verás cada préstamo con su avance de cuotas." />
      ) : (
        <div className="border-t border-regla-fria/60 lg:ml-[14%]">
          {resumenes.map(({ p, s }, i) => (
            <Link
              key={p.id}
              to={`/prestamos/${p.id}`}
              style={{ '--i': i }}
              className="entra press press-suave grid gap-x-8 gap-y-5 border-b border-regla-fria/60 py-8 hover:border-tinta sm:grid-cols-[minmax(0,1fr)_auto] sm:py-10"
            >
              <span className="min-w-0">
                <span className="block text-[1.5rem] leading-tight sm:text-[2.2rem]">{p.entidad}</span>
                <span className="mt-1 block text-sm text-terc">
                  {s.pagadas} de {s.total} cuotas pagadas · {s.proximo ? `próxima el ${formatoFecha(s.proximo)}` : 'sin cuotas pendientes'}
                </span>
              </span>
              <span className="sm:text-right">
                <span className="block text-[1.5rem] tracking-tight sm:text-[2.2rem]">{formatoSoles(s.saldo)}</span>
                <span className="block text-xs text-terc">saldo pendiente</span>
              </span>
              <span className="sm:col-span-2"><ReglaCuotas cuotas={s.cuotas} hoy={hoy} /></span>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
