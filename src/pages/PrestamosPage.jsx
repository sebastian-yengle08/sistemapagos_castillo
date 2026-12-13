// HU-08: lista de préstamos. El asistente los registra; el gerente los consulta.
// Los importes salen de resumenPrestamo (store.js) sin fórmulas nuevas: el saldo es la suma
// de las cuotas no pagadas y no incluye mora ni intereses (ver docs/redesign/ESTADO_ACTUAL.md).
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Landmark, Plus } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { resumenPrestamo } from '../data/store'
import { EncabezadoPagina, Indicador, Vacio, claseBoton } from '../components/ui'
import { estadoVisible } from '../utils/estado'
import { formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoPrestamo, indicadoresPrestamo } from '../utils/prestamos'
import AnilloProgreso from '../components/AnilloProgreso'
import './operaciones.css'

export default function PrestamosPage() {
  const { prestamos, recibos } = useDatos()
  const { perfil } = useAuth()
  const fondo = useLocation()
  const hoy = hoyISO()
  const estadoDe = (c) => estadoVisible(c, hoy)
  const lista = prestamos.map((p) => ({ p, ind: indicadoresPrestamo(resumenPrestamo(p, recibos), estadoDe) }))
  const suma = (campo) => Math.round(lista.reduce((t, { ind }) => t + ind[campo], 0) * 100) / 100
  const vencidas = lista.reduce((t, { ind }) => t + ind.vencidas, 0)

  return (
    <div className="operations-page loans-page">
      <EncabezadoPagina titulo="Préstamos" texto="Avance de pago y próximos vencimientos de cada préstamo.">
        {perfil === 'asistente' && (
          <Link to="/prestamos/nuevo" state={{ fondo }} className={claseBoton('primario')}>
            <Plus size={19} aria-hidden="true" /> Nuevo préstamo
          </Link>
        )}
      </EncabezadoPagina>

      {prestamos.length === 0 ? (
        <Vacio icono={Landmark} titulo="Aún no hay préstamos" texto={perfil === 'asistente' ? 'Registra un préstamo y sus cuotas aparecerán en el calendario.' : 'Cuando el asistente registre un préstamo, aparecerá aquí.'} />
      ) : (
        <>
          <div className="kpi-grid loans-kpis" aria-label="Resumen de préstamos">
            <Indicador etiqueta="Saldo pendiente de cuotas" valor={formatoSoles(suma('saldoCuotas'))} nota="Cuotas por pagar, sin mora ni intereses" destacado indice={0} />
            <Indicador etiqueta="Cuotas pagadas" valor={formatoSoles(suma('pagadoCuotas'))} nota="Monto programado de las cuotas pagadas" tono="pag" indice={1} />
            <Indicador etiqueta="Total programado" valor={formatoSoles(suma('totalProgramado'))} nota={`${prestamos.length} ${prestamos.length === 1 ? 'préstamo' : 'préstamos'}`} indice={2} />
            <Indicador etiqueta="Cuotas vencidas" valor={vencidas} nota={vencidas ? 'Requieren pago' : 'Sin atrasos'} tono={vencidas ? 'venc' : 'neutro'} indice={3} />
          </div>

          <div className="loan-grid">
            {lista.map(({ p, ind }, i) => {
              const estado = estadoPrestamo(ind)
              return (
                <Link key={p.id} to={`/prestamos/${p.id}`} className="loan-card surface reveal" style={{ '--i': i + 4 }}>
                  <div className="loan-card-head">
                    <span className="loan-card-icon" aria-hidden="true"><Landmark size={22} /></span>
                    <div className="min-w-0 flex-1">
                      <h2>{p.entidad}</h2>
                      <p>{p.titular ? `Titular: ${p.titular}` : 'Sin titular registrado'}</p>
                    </div>
                    <span className={`loan-status tone-${estado.tono}`}>{estado.texto}</span>
                  </div>

                  <div className="loan-progress">
                    <AnilloProgreso porcentaje={ind.porcentaje} etiqueta={`${ind.pagadas} de ${ind.total} cuotas pagadas`} />
                    <div className="min-w-0">
                      <p className="loan-progress-title">{ind.pagadas} de {ind.total} cuotas pagadas</p>
                      <p className="loan-progress-sub">{ind.pendientes} {ind.pendientes === 1 ? 'cuota pendiente' : 'cuotas pendientes'}</p>
                    </div>
                  </div>

                  <dl className="loan-figures">
                    <div className="is-main">
                      <dt>Saldo pendiente de cuotas</dt>
                      <dd className="amount">{formatoSoles(ind.saldoCuotas)}</dd>
                    </div>
                    <div>
                      <dt>Pagado en cuotas</dt>
                      <dd className="amount">{formatoSoles(ind.pagadoCuotas)}</dd>
                    </div>
                    <div>
                      <dt>Total programado</dt>
                      <dd className="amount">{formatoSoles(ind.totalProgramado)}</dd>
                    </div>
                  </dl>

                  <div className={`loan-next ${ind.proxima && estadoDe(ind.proxima) === 'Vencido' ? 'is-overdue' : ''}`}>
                    {ind.proxima ? (
                      <>
                        <span>
                          <small>{estadoDe(ind.proxima) === 'Vencido' ? 'Cuota vencida' : 'Próxima cuota'} · {ind.proxima.cuota} de {ind.total}</small>
                          <strong>{formatoFecha(ind.proxima.fechaLimite)}</strong>
                        </span>
                        <b className="amount">{formatoSoles(ind.proxima.monto)}</b>
                      </>
                    ) : (
                      <span><small>Próxima cuota</small><strong>No quedan cuotas por pagar</strong></span>
                    )}
                    <ChevronRight size={18} className="loan-next-arrow" aria-hidden="true" />
                  </div>
                </Link>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
