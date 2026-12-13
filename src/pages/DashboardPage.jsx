import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { resumenDashboard, sumarMontos } from '../data/dashboard'
import { hoyISO, fechaLarga, formatoFecha, sumarDias } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoDeuda, tituloMes } from './Sprint2Common'
import { EncabezadoPagina, Insignia, claseBoton } from '../components/ui'

const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']

function Contador({ valor }) {
  const [visible, setVisible] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setVisible(valor)
      return
    }
    let frame
    let inicio
    const actualizar = tiempo => {
      if (inicio === undefined) inicio = tiempo
      const progreso = Math.min((tiempo - inicio) / 600, 1)
      setVisible(valor * (1 - (1 - progreso) ** 3))
      if (progreso < 1) frame = requestAnimationFrame(actualizar)
    }
    frame = requestAnimationFrame(actualizar)
    return () => cancelAnimationFrame(frame)
  }, [valor])
  return <><span aria-hidden="true">{formatoSoles(visible)}</span><span className="sr-only">{formatoSoles(valor)}</span></>
}

function Deuda({ recibo, hoy }) {
  const fondo = useLocation()
  const estado = estadoDeuda(recibo, hoy)
  return (
    <Link className="debt-row" to={`/recibos/${recibo.id}`} state={{ origen: '/', fondo }}>
      <span className="debt-icon">{recibo.empresa?.charAt(0)}</span>
      <span className="debt-name"><strong>{recibo.empresa}</strong><small>{recibo.tipo} · {formatoFecha(recibo.fechaLimite)}</small></span>
      <span className="debt-amount"><strong>{formatoSoles(recibo.monto)}</strong><Insignia estado={estado} tamano="sm" /></span>
      <ArrowRight size={17} aria-hidden="true" />
    </Link>
  )
}

export default function DashboardPage() {
  const { recibos } = useDatos()
  const { perfil } = useAuth()
  const fondo = useLocation()
  const hoy = hoyISO()
  const { pendientes, total, meses } = resumenDashboard(recibos, hoy)
  const [mes, setMes] = useState(meses[11].mes)
  const [mostrarMes, setMostrarMes] = useState(false)
  const [filtro, setFiltro] = useState('hoy')
  const seleccionado = meses.find(item => item.mes === mes)
  const recibosMes = recibos.filter(recibo => recibo.fechaLimite.startsWith(mes))
  const pendientesMes = recibosMes.filter(recibo => recibo.estado !== 'Pagado')
  const maximo = Math.max(1, ...meses.map(item => item.total))
  const vencidas = pendientes.filter(recibo => recibo.fechaLimite < hoy)
  const hoyVencen = pendientes.filter(recibo => recibo.fechaLimite === hoy)
  const proximas = recibos.filter(recibo => recibo.estado !== 'Pagado' && recibo.fechaLimite > hoy && recibo.fechaLimite <= sumarDias(hoy, 7)).sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite))
  const categorias = [...new Set(pendientes.map(recibo => recibo.tipo))].map(tipo => ({ tipo, total: sumarMontos(pendientes.filter(recibo => recibo.tipo === tipo)) }))
  const cola = perfil === 'asistente' ? { hoy: hoyVencen, vencidas, proximas }[filtro] : [...hoyVencen, ...pendientes.filter(recibo => recibo.fechaLimite !== hoy)]

  return (
    <div className={`dashboard ${perfil === 'asistente' ? 'dashboard-assistant' : ''}`}>
      <EncabezadoPagina
        className="dashboard-heading"
        antetitulo={perfil === 'gerente' ? 'Visión general' : 'Espacio operativo'}
        titulo={perfil === 'gerente' ? 'Dashboard' : 'Tu jornada'}
        texto={`${fechaLarga(hoy)} · ${perfil === 'gerente' ? 'Resumen de las obligaciones de la empresa' : 'Organiza tus próximos vencimientos'}`}
      >
        {perfil === 'asistente' && <Link className={claseBoton('primario')} to="/recibos/nuevo" state={{ origen: '/', fondo }}><Plus size={18} aria-hidden="true" /> Nueva obligación</Link>}
      </EncabezadoPagina>

      <div className="dashboard-grid">
        <section className="hero-panel panel">
          <div className="hero-heading">
            <p className="panel-label">Obligaciones pendientes</p>
            <h2><Contador valor={total} /></h2>
            <Link to="/deudas" className="text-link">Ver obligaciones <ArrowRight size={16} /></Link>
          </div>
          <div className="hero-feature">
            <div className="hero-summary">
              <p>Tu agenda financiera</p>
              <strong>{vencidas.length} {vencidas.length === 1 ? 'vencida' : 'vencidas'}</strong>
              <span>{hoyVencen.length} {hoyVencen.length === 1 ? 'vence' : 'vencen'} hoy · {proximas.length} en 7 días</span>
            </div>
            <div className="orb" aria-hidden="true"><i /><i /><i /></div>
          </div>
        </section>

        {perfil === 'gerente' ? (
          <section className="panel chart-panel">
            <div className="panel-title">
              <div><h2>Evolución de obligaciones</h2><p>Últimos 12 meses · por vencimiento</p></div>
              <Link to="/estadisticas">Ver panorama <ArrowRight size={16} /></Link>
            </div>
            <div className="chart-value"><strong>{formatoSoles(seleccionado?.total)}</strong><span>{tituloMes(mes)}</span></div>
            <div className="chart-legend" aria-hidden="true"><span className="is-pag">Pagado</span><span className="is-pend">Pendiente</span></div>
            <div className="bar-chart bar-chart-stacked">
              {meses.map(item => (
                <button type="button" key={item.mes} onClick={() => setMes(item.mes)} aria-label={`${tituloMes(item.mes)}: total ${formatoSoles(item.total)}, pagado ${formatoSoles(item.pagado)}, pendiente ${formatoSoles(item.pendiente)}`} aria-pressed={mes === item.mes} data-mes={item.mes}>
                  <span className="bar bar-stack" style={{ height: `${Math.max(2, item.total / maximo * 100)}%` }}>
                    {item.pendiente > 0 && <span className="bar-seg is-pend" style={{ flexGrow: item.pendienteCentimos }} />}
                    {item.pagado > 0 && <span className="bar-seg is-pag" style={{ flexGrow: item.pagadoCentimos }} />}
                  </span>
                  <small>{mesesCortos[Number(item.mes.slice(5)) - 1]}</small>
                </button>
              ))}
            </div>
            <label className="month-select">Mes
              <select value={mes} onChange={event => setMes(event.target.value)}>
                {meses.map(item => <option key={item.mes} value={item.mes}>{tituloMes(item.mes)}</option>)}
              </select>
            </label>
            <dl className="month-breakdown" aria-label={`Composición de ${tituloMes(mes)} por vencimiento`}>
              <div><dt>Total del mes</dt><dd>{formatoSoles(seleccionado?.total)}</dd></div>
              <div className="is-pag"><dt>Pagado</dt><dd>{formatoSoles(seleccionado?.pagado)}</dd></div>
              <div className="is-pend"><dt>Pendiente</dt><dd>{formatoSoles(seleccionado?.pendiente)}</dd></div>
            </dl>
            <p className="month-detail">Por fecha de vencimiento · {pendientesMes.length} {pendientesMes.length === 1 ? 'obligación pendiente' : 'obligaciones pendientes'}. El detalle de las obligaciones pagadas está disponible en el reporte mensual PDF.</p>
            <button className="text-link month-toggle" onClick={() => setMostrarMes(!mostrarMes)} aria-expanded={mostrarMes}>
              {mostrarMes ? 'Ocultar' : 'Ver'} obligaciones pendientes <ArrowRight size={16} />
            </button>
            {mostrarMes && <div className="month-list">{pendientesMes.length ? pendientesMes.map(recibo => <Deuda key={recibo.id} recibo={recibo} hoy={hoy} />) : <p>No hay obligaciones pendientes este mes.</p>}</div>}
          </section>
        ) : (
          <section className="panel actions-panel">
            <h2>Accesos rápidos</h2><p>Gestiona tus actividades pendientes</p>
            <div className="action-links">
              <Link to="/deudas">Obligaciones <ArrowRight size={18} /></Link>
              <Link to="/proveedores">Proveedores <ArrowRight size={18} /></Link>
              <Link to="/prestamos">Préstamos y cuotas <ArrowRight size={18} /></Link>
            </div>
          </section>
        )}
      </div>

      <div className={`dashboard-grid lower ${perfil === 'asistente' ? 'operational' : ''}`}>
        <section className="panel list-panel">
          <div className="panel-title">
            <div><h2>{perfil === 'asistente' ? 'Tu cola de trabajo' : 'Requieren atención'}</h2><p>Consulta los vencimientos y su detalle</p></div>
            <Link to="/deudas">Ver todas <ArrowRight size={16} /></Link>
          </div>
          {perfil === 'asistente' && <div className="queue-filters" aria-label="Filtrar obligaciones">{[['hoy', 'Hoy', hoyVencen.length], ['vencidas', 'Vencidas', vencidas.length], ['proximas', 'Próximos 7 días', proximas.length]].map(([valor, etiqueta, cantidad]) => <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>{etiqueta} <span>{cantidad}</span></button>)}</div>}
          {cola.length ? cola.slice(0, 5).map(recibo => <Deuda key={recibo.id} recibo={recibo} hoy={hoy} />) : <div className="empty">No hay obligaciones en esta selección. {perfil === 'asistente' && filtro === 'hoy' && vencidas.length > 0 && <button className="text-link" onClick={() => setFiltro('vencidas')}>Ver {vencidas.length} vencidas <ArrowRight size={16} /></button>}</div>}
        </section>
        {perfil === 'gerente' && <section className="panel categories">
          <div className="panel-title"><div><h2>Por categoría</h2><p>Importes pendientes</p></div></div>
          {categorias.length ? categorias.map(categoria => <div className="category-row" key={categoria.tipo}><span>{categoria.tipo}</span><strong>{formatoSoles(categoria.total)}</strong></div>) : <p className="empty">Sin importes pendientes.</p>}
          <Link className="text-link" to="/reportes">Consultar reportes <ArrowRight size={16} /></Link>
        </section>}
      </div>
    </div>
  )
}
