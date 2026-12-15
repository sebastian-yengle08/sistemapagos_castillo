import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { resumenDashboard, detalleMensual, pagosPorEntidad, sumarMontos } from '../data/dashboard'
import { escalaGrafico } from '../utils/analitica'
import { hoyISO, fechaLarga, formatoFecha, sumarDias } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoDeuda, tituloMes } from './Sprint2Common'
import { Boton, EncabezadoPagina, Insignia, claseBoton } from '../components/ui'
import AccionesReporte from '../components/AccionesReporte'

const mesesCortos = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const mayuscula = texto => texto.replace(/^./, c => c.toUpperCase())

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

function GraficoMensual({ recibos, meses, mes, onMes }) {
  const [porEntidad, setPorEntidad] = useState(false)
  const seleccionado = meses.find(item => item.mes === mes)
  const pagos = pagosPorEntidad(recibos, mes)
  const totalPagado = pagos.reduce((suma, p) => suma + Math.round(p.total * 100), 0) / 100
  const barras = porEntidad
    ? pagos.map(p => ({ clave: p.entidad, etiqueta: p.entidad, nombre: p.entidad, total: p.total }))
    : meses.map(item => ({ clave: item.mes, etiqueta: mesesCortos[Number(item.mes.slice(5)) - 1], nombre: mayuscula(tituloMes(item.mes)), total: item.total }))
  const escala = escalaGrafico(barras.map(b => b.total))
  const abrir = valor => { onMes(valor); setPorEntidad(true) }
  return (
    <section className="panel chart-panel resumen-chart" aria-label={porEntidad ? `Pagos por entidad de ${tituloMes(mes)}` : 'Obligaciones por mes'}>
      <div className="panel-title">
        <div>
          <h2>{porEntidad ? `Pagos por entidad · ${mayuscula(tituloMes(mes))}` : 'Obligaciones por mes'}</h2>
          <p>{porEntidad ? 'Total pagado a cada entidad por las obligaciones con vencimiento en el mes' : 'Monto total por vencimiento, pagado o no · últimos 12 meses. Elige una barra para ver los pagos por entidad.'}</p>
        </div>
        {porEntidad && <Boton onClick={() => setPorEntidad(false)}><ArrowLeft size={17} aria-hidden="true" /> Volver</Boton>}
      </div>
      <div className="chart-value"><strong>{formatoSoles(porEntidad ? totalPagado : seleccionado?.total)}</strong><span>{porEntidad ? 'Total pagado' : tituloMes(mes)}</span></div>
      {porEntidad && !pagos.length ? <p className="resumen-chart-vacio" role="status">No hay pagos registrados en este mes.</p> : (
        <div className="panorama-plot resumen-plot">
          <div className="panorama-axis" aria-hidden="true">{escala.marcas.map(v => <span key={v}>{formatoSoles(v)}</span>)}</div>
          <div className="chart-exact">
            {barras.map(b => {
              const contenido = <>
                <span className="chart-track"><span className="bar" style={{ height: `${escala.altura(b.total)}%` }} /></span>
                <small>{b.etiqueta}</small>
                <span className="chart-tooltip" aria-hidden="true">{b.nombre} · {formatoSoles(b.total)}</span>
              </>
              return porEntidad
                ? <div key={b.clave} className="chart-col" tabIndex={0} role="img" aria-label={`${b.nombre}: ${formatoSoles(b.total)}`}>{contenido}</div>
                : <button key={b.clave} type="button" className="chart-col" onClick={() => abrir(b.clave)} aria-pressed={mes === b.clave} aria-label={`${b.nombre}: ${formatoSoles(b.total)}. Ver pagos por entidad`} data-mes={b.clave}>{contenido}</button>
            })}
          </div>
        </div>
      )}
      <label className="month-select">Mes
        <select value={mes} onChange={event => onMes(event.target.value)}>
          {meses.map(item => <option key={item.mes} value={item.mes}>{tituloMes(item.mes)}</option>)}
        </select>
      </label>
      <dl className="month-breakdown" aria-label={`Composición de ${tituloMes(mes)} por vencimiento`}>
        <div><dt>Total del mes</dt><dd>{formatoSoles(seleccionado?.total)}</dd></div>
        <div className="is-pag"><dt>Pagado</dt><dd>{formatoSoles(seleccionado?.pagado)}</dd></div>
        <div className="is-pend"><dt>Pendiente</dt><dd>{formatoSoles(seleccionado?.pendiente)}</dd></div>
      </dl>
    </section>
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
  const vencidas = pendientes.filter(recibo => recibo.fechaLimite < hoy)
  const hoyVencen = pendientes.filter(recibo => recibo.fechaLimite === hoy)
  const proximas = recibos.filter(recibo => recibo.estado !== 'Pagado' && recibo.fechaLimite > hoy && recibo.fechaLimite <= sumarDias(hoy, 7)).sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite))
  const cola = { hoy: hoyVencen, vencidas, proximas }[filtro]
  const agenda = <div className="hero-feature">
    <div className="hero-summary"><p>Tu agenda financiera</p><strong>{vencidas.length} {vencidas.length === 1 ? 'vencida' : 'vencidas'}</strong><span>{hoyVencen.length} {hoyVencen.length === 1 ? 'vence' : 'vencen'} hoy · {proximas.length} en 7 días</span></div>
    <div className="orb" aria-hidden="true"><i /><i /><i /></div>
  </div>
  const pendientesTotal = <div className="hero-heading">
    <p className="panel-label">Obligaciones pendientes</p>
    <h2><Contador valor={total} /></h2>
    <Link to="/deudas" className="text-link">Ver obligaciones <ArrowRight size={16} /></Link>{perfil === 'gerente' && <p className="month-detail">Incluye obligaciones futuras; el listado operativo muestra las disponibles hasta el mes actual.</p>}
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

      {perfil === 'gerente' ? <>
        <AccionesReporte mes={mes} />
        <GraficoMensual recibos={recibos} meses={meses} mes={mes} onMes={seleccionarMes} />
        <div className="dashboard-grid resumen-inferior">
          <div className="hero-column">
            <section className="hero-panel panel">{pendientesTotal}</section>
            <section className="agenda-panel panel">{agenda}</section>
          </div>
          <section className="panel list-panel">
            <div className="panel-title">
              <div><h2>Detalle de obligaciones del mes</h2><p>{tituloMes(mes)} · obligaciones pendientes</p></div>
            </div>
            <p className="month-detail" aria-live="polite">{tituloMes(mes)} · Total {formatoSoles(seleccionado?.total)} · Pagado {formatoSoles(seleccionado?.pagado)} · Pendiente {formatoSoles(seleccionado?.pendiente)}</p>
            <p className="month-detail">Las obligaciones pagadas se consultan en el PDF del reporte mensual. Los pagos del reporte se agrupan por fecha efectiva de pago.</p>
            {pendientesMes.length ? (verTodas ? pendientesMes : pendientesMes.slice(0, 8)).map(recibo => <Deuda key={recibo.id} recibo={recibo} hoy={hoy} />) : <p className="empty">{detalle.estado === 'vacio' ? 'No hay obligaciones con vencimiento en este mes.' : 'Todas las obligaciones de este mes están pagadas.'}</p>}
            {pendientesMes.length > 8 && <button type="button" className="text-link" onClick={() => setVerTodas(!verTodas)}>{verTodas ? 'Mostrar menos' : `Mostrar ${pendientesMes.length - 8} obligaciones más`}</button>}
          </section>
        </div>
      </> : <>
        <div className="dashboard-grid">
          <div className="hero-column"><section className="hero-panel panel">{pendientesTotal}{agenda}</section></div>
          <section className="panel actions-panel">
            <h2>Accesos rápidos</h2><p>Gestiona tus actividades pendientes</p>
            <div className="action-links">
              <Link to="/deudas">Obligaciones <ArrowRight size={18} /></Link>
              <Link to="/proveedores">Proveedores <ArrowRight size={18} /></Link>
              <Link to="/prestamos">Préstamos y cuotas <ArrowRight size={18} /></Link>
            </div>
          </section>
        </div>
        <div className="dashboard-grid lower operational">
          <section className="panel list-panel">
            <div className="panel-title">
              <div><h2>Tu cola de trabajo</h2><p>Consulta los vencimientos y su detalle</p></div>
              <Link to="/deudas">Ver todas <ArrowRight size={16} /></Link>
            </div>
            <div className="queue-filters" aria-label="Filtrar obligaciones">{[['hoy', 'Hoy', hoyVencen.length], ['vencidas', 'Vencidas', vencidas.length], ['proximas', 'Próximos 7 días', proximas.length]].map(([valor, etiqueta, cantidad]) => <button key={valor} type="button" aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>{etiqueta} <span>{cantidad}</span></button>)}</div>
            {cola.length ? cola.slice(0, 5).map(recibo => <Deuda key={recibo.id} recibo={recibo} hoy={hoy} />) : <div className="empty">No hay obligaciones en esta selección. {filtro === 'hoy' && vencidas.length > 0 && <button className="text-link" onClick={() => setFiltro('vencidas')}>Ver {vencidas.length} vencidas <ArrowRight size={16} /></button>}</div>}
          </section>
        </div>
      </>}
    </div>
  )
}
