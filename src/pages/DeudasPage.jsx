import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { deudasVisibles } from '../data/demoRules'
import { hoyISO, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoVisible } from '../utils/estado'
import { CheckCircle2, ChevronLeft, ChevronRight, Plus, Search, SearchX } from 'lucide-react'
import { Boton, Tarjeta, claseInput, claseBoton, EncabezadoPagina, Indicador, Insignia, Interruptor, Selector, Vacio } from '../components/ui'
import { iconoDeTipo } from '../components/ReciboFila'
import { sum, campo, Encabezado, estadoDeuda, tituloMes } from './Sprint2Common'

const ESTADOS = ['Pendiente', 'Vence pronto', 'Vencida']

export function DeudasPage() {
  const { recibos } = useDatos()
  const { perfil } = useAuth()
  const ubicacion = useLocation()
  const [parametros, setParametros] = useSearchParams()
  const cambiar = (clave, valor) => setParametros(actual => { const p = new URLSearchParams(actual); valor ? p.set(clave, valor) : p.delete(clave); return p }, { replace: true })
  // «Incluir todos» activo por defecto: deudas hasta el mes actual (incluye anteriores).
  const todos = parametros.get('todos') !== '0'
  const busqueda = parametros.get('buscar') || ''
  const tipo = parametros.get('tipo') || ''
  const estado = ESTADOS.includes(parametros.get('estado')) ? parametros.get('estado') : ''
  const mes = /^\d{4}-(0[1-9]|1[0-2])$/.test(parametros.get('mes') || '') ? parametros.get('mes') : ''
  const setBusqueda = valor => cambiar('buscar', valor)
  const setTipo = valor => cambiar('tipo', valor)
  const setEstado = valor => cambiar('estado', valor)
  const hoy = hoyISO()
  const mesActivo = mes || hoy.slice(0, 7)
  const irAMes = (delta) => {
    const [a, m] = mesActivo.split('-').map(Number)
    const fecha = new Date(a, m - 1 + delta, 1)
    const nuevo = `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
    setParametros(actual => { const p = new URLSearchParams(actual); p.set('todos', '0'); p.set('mes', nuevo); return p }, { replace: true })
  }
  const setTodos = (valor) => setParametros(actual => {
    const p = new URLSearchParams(actual)
    if (valor) { p.delete('todos'); p.delete('mes') } else { p.set('todos', '0'); p.set('mes', mesActivo) }
    return p
  }, { replace: true })
  const listado = todos
    ? deudasVisibles(recibos, hoy, false)
    : deudasVisibles(recibos, hoy, true).filter((r) => r.fechaLimite.startsWith(mesActivo))
  const visibles = listado.filter(
    (r) =>
      (!tipo || r.tipo === tipo) &&
      (!estado || estadoDeuda(r, hoy) === estado) &&
      `${r.empresa} ${r.codigo}`.toLowerCase().includes(busqueda.toLowerCase()),
  )
  const hayFiltros = Boolean(busqueda || tipo || estado || !todos)
  const mesSinRecibos = !todos && !listado.length
  const mesTarjeta = todos ? hoy.slice(0, 7) : mesActivo
  const nombreMes = tituloMes(mesActivo).toUpperCase()
  const vencido = sum(visibles.filter((r) => r.fechaLimite < hoy))
  const venceHoy = sum(visibles.filter((r) => estadoVisible(r, hoy) === 'Vence pronto'))
  const indicadores = [
    { etiqueta: 'Pendiente por pagar', valor: sum(visibles), nota: `${visibles.length} ${visibles.length === 1 ? 'obligación' : 'obligaciones'} ${hayFiltros ? 'con los filtros aplicados' : (todos ? 'del mes y anteriores' : `de ${tituloMes(mesActivo)}`)}`, destacado: true },
    { etiqueta: 'Vencido', valor: vencido, tono: vencido > 0 ? 'venc' : 'neutro' },
    { etiqueta: 'Vence pronto', valor: venceHoy, tono: venceHoy > 0 ? 'pend' : 'neutro' },
    { etiqueta: todos ? 'Pendiente del mes' : `Pendiente de ${tituloMes(mesActivo).split(' ')[0]}`, valor: sum(visibles.filter((r) => r.fechaLimite.startsWith(mesTarjeta))), tono: 'neutro' },
  ]
  const limpiarFiltros = () => {
    setParametros({}, { replace: true })
  }
  return (
    <div className="obligations-page">
      <EncabezadoPagina
        titulo="Obligaciones"
        texto="Obligaciones impagas del mes actual y de meses anteriores."
      >
        {perfil === 'asistente' && (
          <Link to="/recibos/nuevo" state={{ origen: `${ubicacion.pathname}${ubicacion.search}`, fondo: ubicacion }} className={claseBoton('primario')}>
            <Plus size={18} aria-hidden="true" /> Nueva obligación
          </Link>
        )}
      </EncabezadoPagina>
      <div className="kpi-grid">
        {indicadores.map((item, indice) => (
          <Indicador key={item.etiqueta} {...item} valor={formatoSoles(item.valor)} indice={indice} />
        ))}
      </div>
      <div className="toolbar reveal" style={{ '--i': 4 }} role="search" aria-label="Filtrar obligaciones">
        <label className="search-field">
          <span className="sr-only">Buscar obligación</span>
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            className={claseInput()}
            placeholder="Buscar empresa o código"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </label>
        <div className={`month-nav ${todos ? 'is-idle' : ''}`} role="group" aria-label="Filtrar por mes">
          <button type="button" aria-label="Mes anterior" onClick={() => irAMes(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <span aria-live="polite">{nombreMes}</span>
          <button type="button" aria-label="Mes siguiente" onClick={() => irAMes(1)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
        <label>
          <span className="sr-only">Filtrar estado</span>
          <Selector value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Estado: todos</option>
            {ESTADOS.map((valor) => (
              <option key={valor}>{valor}</option>
            ))}
          </Selector>
        </label>
        <label>
          <span className="sr-only">Filtrar categoría</span>
          <Selector value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="">Categoría: todas</option>
            {['Servicio', 'Proveedor', 'Impuesto', 'Préstamo'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Selector>
        </label>
        <Interruptor checked={todos} onChange={setTodos}>Incluir todos</Interruptor>
      </div>
      <section className="panel obligations-panel reveal" style={{ '--i': 5 }} aria-label="Listado de obligaciones">
        <div className="obligations-caption">
          <p><strong>{visibles.length}</strong> {visibles.length === 1 ? 'obligación' : 'obligaciones'}{todos ? ' · hasta el mes actual' : ` · ${tituloMes(mesActivo)}`}</p>
          {hayFiltros && <button type="button" className={claseBoton('fantasma', { className: 'btn-compact' })} onClick={limpiarFiltros}>Limpiar filtros</button>}
        </div>
        {visibles.length ? (
          <div className="obligations-table">
            <div className="obligation-head" aria-hidden="true"><span>Beneficiario</span><span>Categoría</span><span>Vencimiento</span><span>Importe</span><span>Estado</span><span /></div>
            {visibles.map((r) => {
              const IconoTipo = iconoDeTipo(r.tipo)
              const estadoFila = estadoDeuda(r, hoy)
              return (
                <Link key={r.id} to={`/recibos/${r.id}`} state={{ origen: `${ubicacion.pathname}${ubicacion.search}`, fondo: ubicacion }} className="obligation-row" aria-label={`${r.empresa}, ${r.tipo}, vence ${formatoFecha(r.fechaLimite)}, ${formatoSoles(r.monto)}, ${estadoFila}`}>
                  <span className="obligation-name">
                    <span className={`obligation-icon ${estadoFila === 'Vencida' ? 'is-overdue' : ''}`} aria-hidden="true"><IconoTipo size={18} /></span>
                    <span><strong>{r.empresa}</strong><small>{r.codigo}</small></span>
                  </span>
                  <span className="obligation-type">{r.tipo}</span>
                  <span className="obligation-date">{formatoFecha(r.fechaLimite)}</span>
                  <strong className="obligation-amount">{formatoSoles(r.monto)}</strong>
                  <span className="obligation-state"><Insignia estado={estadoFila} tamano="sm" /></span>
                  <ChevronRight size={18} className="obligation-arrow" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        ) : (
          <Vacio
            compacto
            icono={hayFiltros && !mesSinRecibos ? SearchX : CheckCircle2}
            titulo={mesSinRecibos ? 'No hay pagos por realizar este mes' : hayFiltros ? 'Sin resultados para estos filtros' : 'No hay obligaciones pendientes'}
            texto={mesSinRecibos ? `Sin obligaciones pendientes en ${tituloMes(mesActivo)}.` : hayFiltros ? 'Prueba con otra búsqueda o limpia los filtros.' : 'Las obligaciones pagadas se detallan en el reporte mensual PDF.'}
          >
            {hayFiltros && !mesSinRecibos && <Boton variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Boton>}
          </Vacio>
        )}
      </section>
    </div>
  )
}
