// Detalle de un préstamo: el saldo como titular, la regla de cuotas en grande y las cuotas como un libro de filas.
// El asistente puede editarlo; el gerente solo lo consulta.
import { Link, useLocation, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Landmark } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDatos } from '../data/useDatos'
import { resumenPrestamo } from '../data/store'
import { Insignia, Vacio } from '../components/ui'
import { ReglaCuotas } from './PrestamosPage'
import { estadoVisible } from '../utils/estado'
import { formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { interesCuota, totalPagoCuota } from '../utils/prestamos'

export default function PrestamoDetallePage() {
  const { id } = useParams()
  const { prestamos, recibos } = useDatos()
  const { state } = useLocation()
  const { perfil } = useAuth()
  const p = prestamos.find((x) => x.id === id)
  if (!p) {
    return (
      <Vacio icono={Landmark} titulo="No encontramos este préstamo">
        <Link to="/prestamos" className="mt-3 inline-flex min-h-12 items-center bg-brand px-5 text-sobre-brasa">
          Ver préstamos
        </Link>
      </Vacio>
    )
  }
  const s = resumenPrestamo(p, recibos)
  const hoy = hoyISO()

  return (
    <div>
      <Link to="/prestamos" className="press mt-6 inline-flex min-h-11 items-center gap-2 text-[0.8rem] uppercase tracking-[0.12em] text-suave hover:text-tinta">
        <ArrowLeft size={16} aria-hidden="true" /> Préstamos
      </Link>
      {state?.aviso && (
        <p role="status" className="mt-3 flex items-center gap-2 text-pag-tx">
          <CheckCircle2 size={20} aria-hidden="true" /> {state.aviso}
        </p>
      )}

      <section aria-label="Resumen" className="pb-14 pt-8 sm:pb-20 sm:pt-12 lg:pl-[14%]">
        <h1 className="text-[clamp(2.6rem,7.5vw,6.5rem)] tracking-[-0.02em]">
          <span className="linea" style={{ '--l': 0 }}><span>{p.entidad}</span></span>
        </h1>
        <p className="cuenta mt-8 max-w-[38rem] text-[1.15rem] leading-[1.25] tracking-[-0.01em] sm:text-[1.6rem]" style={{ animationDelay: '250ms' }}>
          Quedan {formatoSoles(s.saldo)} por pagar de {formatoSoles(s.totalCuotas)}. Se pagaron {s.pagadas} de {s.total} cuotas.
          {p.titular && <span className="mt-3 block text-sm text-terc">Titular: {p.titular}</span>}
        </p>
        {perfil === 'asistente' && (
          <p className="mt-6 text-[1.15rem] sm:text-[1.4rem]">
            <Link to={`/prestamos/${p.id}/editar`} className="border-b border-tinta hover:text-suave">editar este préstamo</Link>
          </p>
        )}
      </section>

      <div className="lg:ml-[14%]">
        <ReglaCuotas cuotas={s.cuotas} hoy={hoy} alta />
        <h2 className="mb-1 mt-16 text-[1.15rem] uppercase tracking-[0.08em] sm:text-[1.5rem]">Cuotas</h2>
        <div className="border-t border-regla-fria/60">
          {s.cuotas.map((c) => {
            const interes = interesCuota(c)
            return (
              <Link
                key={c.id}
                to={`/recibos/${c.id}`}
                state={{ origen: `/prestamos/${p.id}` }}
                className="press press-suave grid grid-cols-[3.2rem_minmax(0,1fr)_auto] items-center gap-x-4 border-b border-regla-fria/60 py-5 hover:border-tinta sm:grid-cols-[6rem_minmax(0,1fr)_auto_auto] sm:gap-x-8 sm:py-6"
              >
                <span className="text-[2rem] leading-none tracking-[-0.02em] sm:text-[3rem]">{c.cuota}</span>
                <span className="min-w-0">
                  <span className="block text-[1.05rem] sm:text-[1.4rem]">{formatoFecha(c.fechaLimite)}</span>
                  <span className="block text-xs text-terc">
                    cuota {c.cuota} de {s.total}
                    {interes > 0 && <span className="text-pend-tx"> · interés {formatoSoles(interes)}</span>}
                  </span>
                </span>
                <span className="text-right sm:text-[1.4rem]">{formatoSoles(totalPagoCuota(c))}</span>
                <span className="col-span-3 mt-2 sm:col-span-1 sm:mt-0 sm:w-32 sm:text-right"><Insignia estado={estadoVisible(c, hoy)} /></span>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
