// HU-08: lista de préstamos (gerente).
import { Link } from 'react-router-dom'
import { Landmark, Plus } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { resumenPrestamo } from '../data/store'
import { Tarjeta, Vacio } from '../components/ui'
import { formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

export default function PrestamosPage() {
  const { prestamos, recibos } = useDatos()
  const { perfil } = useAuth()

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-suave">Cuentas por pagar</p>
          <h1 className="mt-1 text-4xl leading-none sm:text-5xl">Préstamos</h1>
          <p className="mt-2 text-suave">Cada cuota se convierte en un recibo que el asistente paga.</p>
        </div>
        {perfil === 'asistente' && (
          <Link to="/prestamos/nuevo" className="press inline-flex min-h-12 items-center gap-2 rounded-xl bg-brand px-5 font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(11,13,16,.3)] hover:bg-brand-dark sm:min-h-11">
            <Plus size={20} aria-hidden="true" /> Nuevo préstamo
          </Link>
        )}
      </div>

      {prestamos.length === 0 ? (
        <div className="mt-6">
          <Vacio icono={Landmark} titulo="Aún no hay préstamos" texto={perfil === 'asistente' ? 'Registra un préstamo y sus cuotas aparecerán en el calendario.' : 'Cuando el asistente registre un préstamo, aparecerá aquí.'} />
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {prestamos.map((p) => {
            const s = resumenPrestamo(p, recibos)
            const pct = s.total ? Math.round((s.pagadas / s.total) * 100) : 0
            return (
              <Link key={p.id} to={`/prestamos/${p.id}`} className="press press-suave block rounded-2xl">
                <Tarjeta className="p-5 transition-colors hover:bg-sup3">
                  <div className="flex items-center gap-3">
                    <span className="grid h-12 w-12 place-items-center rounded-xl bg-tinta/10 text-tinta">
                      <Landmark size={24} aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate font-display text-xl font-semibold">{p.entidad}</h2>
                      <p className="text-sm text-suave">
                        {s.pagadas} de {s.total} cuotas pagadas
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-tinta/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avance de cuotas pagadas">
                    <div className="h-full rounded-full bg-brand transition-[width] duration-500 ease-salida" style={{ width: `${pct}%` }} />
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3">
                    <div>
                      <dt className="text-[0.72rem] font-bold uppercase tracking-[0.08em] text-suave">Saldo pendiente</dt>
                      <dd className="mt-0.5 font-display text-2xl font-semibold">{formatoSoles(s.saldo)}</dd>
                    </div>
                    <div>
                      <dt className="text-[0.72rem] font-bold uppercase tracking-[0.08em] text-suave">Próximo vencimiento</dt>
                      <dd className="mt-0.5 font-display text-2xl font-semibold">{s.proximo ? formatoFecha(s.proximo) : '—'}</dd>
                    </div>
                  </dl>
                </Tarjeta>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
