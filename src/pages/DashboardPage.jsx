import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Plus } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { resumenDashboard, detalleMensual, sumarMontos } from '../data/dashboard'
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
  const resumen = resumenDashboard(recibos, hoy)
  const pendientes = perfil === 'gerente' ? recibos.filter(r => r.estado !== 'Pagado') : resumen.pendientes
  const total = perfil === 'gerente' ? sumarMontos(pendientes) : resumen.total
  const { meses } = resumen
  const [mes, setMes] = useState(meses[11].mes)
  const [verTodas, setVerTodas] = useState(false)
  const seleccionarMes = valor => { setMes(valor); setVerTodas(false) }
  const [filtro, setFiltro] = useState('hoy')
  const seleccionado = meses.find(item => item.mes === mes)
  const detalle = detalleMensual(recibos, mes)
  const pendientesMes = detalle.pendientes
  const maximo = Math.max(1, ...meses.map(item => item.total))
  const vencidas = pendientes.filter(recibo => recibo.fechaLimite < hoy)
  const hoyVencen = pendientes.filter(recibo => recibo.fechaLimite === hoy)
  const proximas = recibos.filter(recibo => recibo.estado !== 'Pagado' && recibo.fechaLimite > hoy && recibo.fechaLimite <= sumarDias(hoy, 7)).sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite))
  const colores = ['var(--category-service)', 'var(--category-provider)', 'var(--category-tax)', 'var(--category-loan)']
  let desde = 0
  const categorias = detalle.categorias.map((categoria, i) => { const inicio = desde; desde += categoria.porcentaje; return { ...categoria, inicio, color: colores[i % colores.length] } })
  const cola = perfil === 'asistente' ? { hoy: hoyVencen, vencidas, proximas }[filtro] : [...hoyVencen, ...pendientes.filter(recibo => recibo.fechaLimite !== hoy)]
  const agenda = <div className="hero-feature">
    <div className="hero-summary"><p>Tu agenda financiera</p><strong>{vencidas.length} {vencidas.length === 1 ? 'vencida' : 'vencidas'}</strong><span>{hoyVencen.length} {hoyVencen.length === 1 ? 'vence' : 'vencen'} hoy · {proximas.length} en 7 días</span></div>
    <div className="orb" aria-hidden="true"><i /><i /><i /></div>
  </div>

  return (
    <div className={`dashboard ${perfil === 'asistente' ? 'dashboard-assistant' : ''}`}>
      <EncabezadoPagina
        className="dashboard-heading"
        antetitulo={perfil === 'gerente' ? 'Visión general' : 'Espacio operativo'}
        titulo={perfil === 'gerente' ? 'Resumen financiero' : 'Resumen operativo'}
        texto={`${fechaLarga(hoy)} · ${perfil === 'gerente' ? 'Resumen de las obligaciones de la empresa' : 'Organiza tus próximos vencimientos'}`}
      >
        {perfil === 'asistente' && <Link className={claseBoton('primario')} to="/recibos/nuevo" state={{ origen: '/', fondo }}><Plus size={18} aria-hidden="true" /> Nueva obligación</Link>}
      </EncabezadoPagina>

      <div className="dashboard-grid">
        <div className="hero-column"><section className="hero-panel panel">
          <div className="hero-heading">
            <p className="panel-label">Obligaciones pendientes</p>
            <h2><Contador valor={total} /></h2>
            <Link to="/deudas" className="text-link">Ver obligaciones <ArrowRight size={16} /></Link>{perfil === 'gerente' && <p className="month-detail">Incluye obligaciones futuras; el listado operativo muestra las disponibles hasta el mes actual.</p>}
          </div>
          {perfil === 'asistente' && agenda}
        </section>{perfil === 'gerente' && <section className="agenda-panel panel">{agenda}</section>}</div>

        {perfil === 'gerente' ? (
          <section className="panel chart-panel">
            <div className="panel-title">
              <div><h2>Evolución de obligaciones</h2><p>Últimos 12 meses · por vencimiento</p></div>
            </div>
            <div className="chart-value"><strong>{formatoSoles(seleccionado?.total)}</strong><span>{tituloMes(mes)}</span></div>
            <div className="chart-legend" aria-hidden="true"><span className="is-pag">Pagado</span><span className="is-pend">Pendiente</span></div>
            <div className="bar-chart bar-chart-stacked">
              {meses.map(item => (
                <button type="button" key={item.mes} onClick={() => seleccionarMes(item.mes)} aria-label={`${tituloMes(item.mes)}: total ${formatoSoles(item.total)}, pagado ${formatoSoles(item.pagado)}, pendiente ${formatoSoles(item.pendiente)}`} aria-pressed={mes === item.mes} data-mes={item.mes}>
                  <span className="bar bar-stack" style={{ height: `${Math.max(2, item.total / maximo * 100)}%` }}>
                    {item.pendiente > 0 && <span className="bar-seg is-pend" style={{ flexGrow: item.pendienteCentimos }} />}
                    {item.pagado > 0 && <span className="bar-seg is-pag" style={{ flexGrow: item.pagadoCentimos }} />}
                  </span>
                  <small>{mesesCortos[Number(item.mes.slice(5)) - 1]}</small>
                </button>
              ))}
            </div>
            <label className="month-select">Mes
              <select value={mes} onChange={event => seleccionarMes(event.target.value)}>
                {meses.map(item => <option key={item.mes} value={item.mes}>{tituloMes(item.mes)}</option>)}
              </select>
            </label>
            <dl className="month-breakdown" aria-label={`Composición de ${tituloMes(mes)} por vencimiento`}>
              <div><dt>Total del mes</dt><dd>{formatoSoles(seleccionado?.total)}</dd></div>
              <div className="is-pag"><dt>Pagado</dt><dd>{formatoSoles(seleccionado?.pagado)}</dd></div>
              <div className="is-pend"><dt>Pendiente</dt><dd>{formatoSoles(seleccionado?.pendiente)}</dd></div>
            </dl>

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
            <div><h2>{perfil === 'asistente' ? 'Tu cola de trabajo' : 'Detalle de obligaciones del mes'}</h2><p>{perfil === 'asistente' ? 'Consulta los vencimientos y su detalle' : `${tituloMes(mes)} · obligaciones pendientes`}</p></div>
            {perfil === 'asistente' && <Link to="/deudas">Ver todas <ArrowRight size={16} /></Link>}
          </div>
          {perfil === 'asistente' && <div className="queue-filters" aria-label="Filtrar obligaciones">{[['hoy', 'Hoy', hoyVencen.length], ['vencidas', 'Vencidas', vencidas.length], ['proximas', 'Próximos 7 días', proximas.length]].map(([valor, etiqueta, cantidad]) => <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>{etiqueta} <span>{cantidad}</span></button>)}</div>}
          {perfil === 'asistente' ? (cola.length ? cola.slice(0, 5).map(recibo => <Deuda key={recibo.id} recibo={recibo} hoy={hoy} />) : <div className="empty">No hay obligaciones en esta selección. {filtro === 'hoy' && vencidas.length > 0 && <button className="text-link" onClick={() => setFiltro('vencidas')}>Ver {vencidas.length} vencidas <ArrowRight size={16} /></button>}</div>) : <><p className="month-detail" aria-live="polite">{tituloMes(mes)} · Total {formatoSoles(seleccionado?.total)} · Pagado {formatoSoles(seleccionado?.pagado)} · Pendiente {formatoSoles(seleccionado?.pendiente)}</p><p className="month-detail">Las obligaciones pagadas se consultan en el PDF del reporte mensual. Los pagos del reporte se agrupan por fecha efectiva de pago.</p><Link className="text-link" to={`/reportes?mes=${mes}`}>Consultar reporte de {tituloMes(mes)} <ArrowRight size={16} /></Link>{pendientesMes.length ? (verTodas ? pendientesMes : pendientesMes.slice(0, 8)).map(recibo => <Deuda key={recibo.id} recibo={recibo} hoy={hoy} />) : <p className="empty">{detalle.estado === 'vacio' ? 'No hay obligaciones con vencimiento en este mes.' : 'Todas las obligaciones de este mes están pagadas.'}</p>}{pendientesMes.length > 8 && <button type="button" className="text-link" onClick={() => setVerTodas(!verTodas)}>{verTodas ? 'Mostrar menos' : `Mostrar ${pendientesMes.length - 8} obligaciones más`}</button>}</>}
        </section>
        {perfil === 'gerente' && <section className="panel analytics-categories">
          <div className="panel-title"><div><h2>Distribución por categoría</h2><p>Total de obligaciones · {tituloMes(mes)}</p></div></div>
          {detalle.total > 0 ? <div className="category-chart"><div className="category-donut category-interactive"><svg viewBox="0 0 160 160" role="img" aria-label="Distribución del total mensual por categoría">{categorias.filter(c => c.total > 0).map(c => <circle key={c.tipo} cx="80" cy="80" r="62" pathLength="100" fill="none" stroke={c.color} strokeWidth="22" strokeDasharray={`${c.porcentaje} ${100 - c.porcentaje}`} strokeDashoffset={-c.inicio} transform="rotate(-90 80 80)" />)}</svg><div className="category-center"><small>Total</small><strong>{formatoSoles(detalle.total)}</strong></div></div><div className="category-legend">{categorias.map(c => <div className="category-row" key={c.tipo}><span><i style={{ background: c.color }} />{c.tipo}</span><strong>{formatoSoles(c.total)} <small>{c.porcentaje.toFixed(1)}%</small></strong></div>)}</div></div> : <p className="analytics-empty">No hay importes para distribuir en este mes.</p>}
        </section>}
      </div>
    </div>
  )
}
