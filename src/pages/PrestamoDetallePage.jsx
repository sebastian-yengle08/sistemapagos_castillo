// HU-08: detalle de un préstamo, con su cronograma completo. El asistente puede editarlo; el gerente solo lo consulta.
// Saldo, mora e intereses usan las funciones existentes (resumenPrestamo, interesCuota, totalPagoCuota)
// sin cambiar sus fórmulas. La mora registrada se informa aparte y no se suma al saldo.
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarClock, CheckCircle2, Info, Landmark, Pencil } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDatos } from '../data/useDatos'
import { resumenPrestamo } from '../data/store'
import { Boton, EncabezadoPagina, Insignia, Segmentado, Vacio, Ventana, claseBoton } from '../components/ui'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { estadoVisible } from '../utils/estado'
import { formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoPrestamo, indicadoresPrestamo, interesCuota, totalPagoCuota } from '../utils/prestamos'
import AnilloProgreso from '../components/AnilloProgreso'
import './operaciones.css'

const FILTROS = [
  { valor: 'Todas', etiqueta: 'Todas' },
  { valor: 'Pendientes', etiqueta: 'Por pagar' },
  { valor: 'Pagadas', etiqueta: 'Pagadas' },
]

export default function PrestamoDetallePage() {
  const { id } = useParams()
  const { prestamos, recibos } = useDatos()
  const fondo = useLocation()
  const { state } = fondo
  const { perfil } = useAuth()
  const navegar = useNavigate()
  const [filtro, setFiltro] = useState('Todas')
  const [cancelando, setCancelando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [errorCancelacion, setErrorCancelacion] = useState('')
  const [enviando, setEnviando] = useState(false)
  const p = prestamos.find((x) => x.id === id)
  if (!p) {
    return (
      <Vacio icono={Landmark} titulo="No encontramos este préstamo">
        <Link to="/prestamos" className={claseBoton('primario', { className: 'mt-3' })}>Ver préstamos</Link>
      </Vacio>
    )
  }
  const hoy = hoyISO()
  const estadoDe = (c) => estadoVisible(c, hoy)
  const s = resumenPrestamo(p, recibos)
  const ind = indicadoresPrestamo(s, estadoDe)
  const estado = estadoPrestamo(ind)
  const cuotas = s.cuotas.filter((c) => (filtro === 'Todas' ? true : filtro === 'Pagadas' ? c.estado === 'Pagado' : c.estado !== 'Pagado'))
  const origen = { origen: `/prestamos/${p.id}`, fondo }

  return (
    <div className="operations-page loan-detail">
      <Link to="/prestamos" className="back-link">
        <ArrowLeft size={18} aria-hidden="true" /> Préstamos
      </Link>
      {state?.aviso && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-pag-bd bg-pag-bg px-4 py-3 font-semibold text-pag-tx">
          <CheckCircle2 size={20} aria-hidden="true" /> {state.aviso}
        </p>
      )}
      <EncabezadoPagina titulo={p.entidad} texto={p.titular ? `Titular: ${p.titular}` : 'Sin titular registrado'}>
        {perfil === 'asistente' && (
          <Link to={`/prestamos/${p.id}/editar`} className={claseBoton('secundario')}>
            <Pencil size={17} aria-hidden="true" /> Editar préstamo
          </Link>
        )}
      </EncabezadoPagina>
      {perfil === 'asistente' && <Boton onClick={() => setCancelando(true)}>Cancelar préstamo</Boton>}
      <Ventana abierta={cancelando} onCerrar={() => !enviando && setCancelando(false)} titulo="Cancelar préstamo">
        <h2>Cancelar préstamo</h2><p>La cancelación solo es posible si no hay movimientos financieros.</p>
        <label>Motivo<textarea value={motivo} onChange={e => setMotivo(e.target.value)} minLength={5} maxLength={200} /></label>
        {errorCancelacion && <p role="alert">{errorCancelacion}</p>}
        <Boton disabled={enviando || motivo.trim().length < 5} onClick={async () => { if (enviando) return; setEnviando(true); try { await operaciones.cancelarPrestamo(p.id, motivo); await refrescarDatos({ silencioso: true }); navegar('/prestamos', { replace: true }) } catch (e) { setErrorCancelacion(e.hint || 'No se pudo cancelar el préstamo. Actualiza y verifica sus movimientos.') } finally { setEnviando(false) } }}>Confirmar cancelación</Boton>
      </Ventana>

      <section className="panel loan-summary reveal" style={{ '--i': 0 }} aria-label="Resumen del préstamo">
        <div className="loan-summary-progress">
          <AnilloProgreso porcentaje={ind.porcentaje} tamano={104} grosor={10} etiqueta={`${ind.pagadas} de ${ind.total} cuotas pagadas`} />
          <div>
            <span className={`loan-status tone-${estado.tono}`}>{estado.texto}</span>
            <p className="loan-progress-title mt-2">{ind.pagadas} de {ind.total} cuotas pagadas</p>
            <p className="loan-progress-sub">{ind.pendientes} {ind.pendientes === 1 ? 'cuota pendiente' : 'cuotas pendientes'}</p>
          </div>
        </div>
        <dl className="loan-summary-figures">
          <div className="is-main">
            <dt>Saldo pendiente de cuotas</dt>
            <dd className="amount">{formatoSoles(ind.saldoCuotas)}</dd>
            <p>Sin mora ni intereses</p>
          </div>
          <div>
            <dt>Pagado en cuotas</dt>
            <dd className="amount">{formatoSoles(ind.pagadoCuotas)}</dd>
            <p>Monto programado</p>
          </div>
          <div>
            <dt>Total programado</dt>
            <dd className="amount">{formatoSoles(ind.totalProgramado)}</dd>
            <p>{ind.total} cuotas</p>
          </div>
          <div>
            <dt>{ind.proxima && estadoDe(ind.proxima) === 'Vencido' ? 'Cuota vencida' : 'Próxima cuota'}</dt>
            <dd className={ind.proxima && estadoDe(ind.proxima) === 'Vencido' ? 'text-venc-tx' : ''}>{ind.proxima ? formatoFecha(ind.proxima.fechaLimite) : '—'}</dd>
            <p>{ind.proxima ? `Cuota ${ind.proxima.cuota} · ${formatoSoles(ind.proxima.monto)}` : 'No quedan cuotas'}</p>
          </div>
        </dl>
        {ind.interesRegistrado > 0 && (
          <p className="loan-note">
            <Info size={16} aria-hidden="true" />
            <span>Mora o intereses registrados en los pagos, informados aparte y no incluidos en el saldo pendiente: <b className="amount">{formatoSoles(ind.interesRegistrado)}</b></span>
          </p>
        )}
      </section>

      <section className="panel loan-schedule reveal" style={{ '--i': 1 }} aria-labelledby="cronograma">
        <div className="loan-schedule-head">
          <div>
            <h2 id="cronograma" className="panel-title">Cronograma de cuotas</h2>
            <p>{cuotas.length} {cuotas.length === 1 ? 'cuota' : 'cuotas'}</p>
          </div>
          <Segmentado
            etiqueta="Filtrar cuotas"
            valor={filtro}
            onCambio={setFiltro}
            opciones={FILTROS.map((f) => ({ ...f, cantidad: f.valor === 'Todas' ? ind.total : f.valor === 'Pagadas' ? ind.pagadas : ind.pendientes }))}
          />
        </div>

        {cuotas.length === 0 ? (
          <Vacio compacto icono={filtro === 'Pagadas' ? CalendarClock : CheckCircle2} titulo={filtro === 'Pagadas' ? 'Aún no hay cuotas pagadas' : 'No hay cuotas por pagar'} />
        ) : (
          <>
            {/* Escritorio y tableta: tabla */}
            <div className="loan-table-wrap">
              <table className="loan-table">
                <thead>
                  <tr>
                    <th scope="col">Cuota</th>
                    <th scope="col">Vencimiento</th>
                    <th scope="col" className="num">Monto de cuota</th>
                    <th scope="col" className="num">Mora o interés</th>
                    <th scope="col" className="num">Importe pagado</th>
                    <th scope="col" className="num">Estado</th>
                  </tr>
                </thead>
                <tbody key={filtro}>
                  {cuotas.map((c) => {
                    const e = estadoDe(c)
                    const interes = interesCuota(c)
                    const esProxima = ind.proxima?.id === c.id
                    return (
                      <tr key={c.id} className={`state-${e === 'Pagado' ? 'pag' : e === 'Vencido' ? 'venc' : 'pend'} ${esProxima ? 'is-next' : ''}`}>
                        <td>
                          <Link to={`/recibos/${c.id}`} state={origen} className="loan-cuota-link">
                            Cuota {c.cuota} <span>de {s.total}</span>
                          </Link>
                          {esProxima && <span className="loan-next-tag">{e === 'Vencido' ? 'Atrasada' : 'Próxima'}</span>}
                        </td>
                        <td>{formatoFecha(c.fechaLimite)}</td>
                        <td className="num amount">{formatoSoles(c.monto)}</td>
                        <td className={`num amount ${interes > 0 ? 'has-interest' : 'is-muted'}`}>{interes > 0 ? formatoSoles(interes) : '—'}</td>
                        <td className="num amount">{c.pago ? formatoSoles(totalPagoCuota(c)) : <span className="is-muted">—</span>}</td>
                        <td className="num"><Insignia estado={e} tamano="sm" /></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Celular: lista */}
            <ol className="loan-schedule-list" key={`m-${filtro}`}>
              {cuotas.map((c) => {
                const e = estadoDe(c)
                const interes = interesCuota(c)
                return (
                  <li key={c.id}>
                    <Link to={`/recibos/${c.id}`} state={origen} className={`schedule-item state-${e === 'Pagado' ? 'pag' : e === 'Vencido' ? 'venc' : 'pend'}`}>
                      <span className="schedule-main">
                        <strong>Cuota {c.cuota} de {s.total}</strong>
                        <small>Vence {formatoFecha(c.fechaLimite)}{interes > 0 ? ` · Mora ${formatoSoles(interes)}` : ''}</small>
                      </span>
                      <span className="schedule-side">
                        <b className="amount">{formatoSoles(c.pago ? totalPagoCuota(c) : c.monto)}</b>
                        <Insignia estado={e} tamano="sm" />
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ol>
          </>
        )}
      </section>
    </div>
  )
}
