import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { iniciarPagoSimulado, resolverPagoSimulado } from '../data/store'
import { deudasVisibles } from '../data/demoRules'
import { hoyISO, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoVisible } from '../utils/estado'
import { CheckCircle2, ChevronRight, Plus, Search, SearchX } from 'lucide-react'
import { Boton, Tarjeta, claseInput, claseBoton, EncabezadoPagina, Indicador, Insignia, Interruptor, Selector, Vacio } from '../components/ui'
import { iconoDeTipo } from '../components/ReciboFila'
import { sum, campo, Encabezado, estadoDeuda } from './Sprint2Common'

export function DeudasPage() {
  const { recibos } = useDatos()
  const { perfil } = useAuth()
  const ubicacion = useLocation()
  const [futuras, setFuturas] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const [tipo, setTipo] = useState('')
  const [estado, setEstado] = useState('')
  const hoy = hoyISO()
  const pendientes = recibos.filter((r) => r.estado !== 'Pagado')
  const actual = deudasVisibles(recibos, hoy)
  const visibles = deudasVisibles(recibos, hoy, futuras).filter(
    (r) =>
      (!tipo || r.tipo === tipo) &&
      (!estado || estadoDeuda(r, hoy) === estado) &&
      `${r.empresa} ${r.codigo}`.toLowerCase().includes(busqueda.toLowerCase()),
  )
  const vencido = sum(actual.filter((r) => r.fechaLimite < hoy))
  const venceHoy = sum(pendientes.filter((r) => estadoVisible(r, hoy) === 'Vence pronto'))
  const indicadores = [
    { etiqueta: 'Pendiente por pagar', valor: sum(actual), nota: `${actual.length} ${actual.length === 1 ? 'obligación' : 'obligaciones'} del mes y anteriores`, destacado: true },
    { etiqueta: 'Vencido', valor: vencido, tono: vencido > 0 ? 'venc' : 'neutro' },
    { etiqueta: 'Vence pronto', valor: venceHoy, tono: venceHoy > 0 ? 'pend' : 'neutro' },
    { etiqueta: 'Pendiente del mes', valor: sum(pendientes.filter((r) => r.fechaLimite.slice(0, 7) === hoy.slice(0, 7))), tono: 'neutro' },
  ]
  const hayFiltros = Boolean(busqueda || tipo || estado || futuras)
  const limpiarFiltros = () => {
    setBusqueda('')
    setTipo('')
    setEstado('')
    setFuturas(false)
  }
  return (
    <div className="obligations-page">
      <EncabezadoPagina
        titulo="Obligaciones"
        texto="Obligaciones impagas del mes actual y de meses anteriores."
      >
        {perfil === 'asistente' && (
          <Link to="/recibos/nuevo" state={{ origen: '/deudas', fondo: ubicacion }} className={claseBoton('primario')}>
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
        <label>
          <span className="sr-only">Filtrar estado</span>
          <Selector value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Estado: todos</option>
            {['Pendiente', 'Vence pronto', 'Vencida', 'Pago en procesamiento'].map((valor) => (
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
        <Interruptor checked={futuras} onChange={setFuturas}>Incluir futuras</Interruptor>
      </div>
      <section className="panel obligations-panel reveal" style={{ '--i': 5 }} aria-label="Listado de obligaciones">
        <div className="obligations-caption">
          <p><strong>{visibles.length}</strong> {visibles.length === 1 ? 'obligación' : 'obligaciones'}{futuras ? ' · incluye futuras' : ''}</p>
          {hayFiltros && <button type="button" className={claseBoton('fantasma', { className: 'btn-compact' })} onClick={limpiarFiltros}>Limpiar filtros</button>}
        </div>
        {visibles.length ? (
          <div className="obligations-table">
            <div className="obligation-head" aria-hidden="true"><span>Beneficiario</span><span>Categoría</span><span>Vencimiento</span><span>Importe</span><span>Estado</span><span /></div>
            {visibles.map((r) => {
              const IconoTipo = iconoDeTipo(r.tipo)
              const estadoFila = estadoDeuda(r, hoy)
              return (
                <Link key={r.id} to={`/recibos/${r.id}`} state={{ origen: '/deudas', fondo: ubicacion }} className="obligation-row" aria-label={`${r.empresa}, ${r.tipo}, vence ${formatoFecha(r.fechaLimite)}, ${formatoSoles(r.monto)}, ${estadoFila}`}>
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
            icono={hayFiltros ? SearchX : CheckCircle2}
            titulo={hayFiltros ? 'Sin resultados para estos filtros' : 'No hay obligaciones pendientes'}
            texto={hayFiltros ? 'Prueba con otra búsqueda o limpia los filtros.' : 'Las obligaciones pagadas se consultan en los reportes mensuales.'}
          >
            {hayFiltros && <Boton variante="secundario" onClick={limpiarFiltros}>Limpiar filtros</Boton>}
          </Vacio>
        )}
      </section>
    </div>
  )
}
export function PagoSimuladoPage() {
  const { id } = useParams()
  const navegar = useNavigate()
  const { recibos, proveedores = [], metodos = [] } = useDatos()
  const r = recibos.find((x) => x.id === id)
  const proveedor = proveedores.find((p) =>
    r?.proveedorId ? p.id === r.proveedorId : p.nombre === r?.empresa,
  )
  const activos = metodos.filter((m) => m.activo)
  const [metodo, setMetodo] = useState(
    () => activos.find((m) => m.predeterminado)?.id || activos[0]?.id || '',
  )
  const [resultado, setResultado] = useState('aprobado')
  const [paso, setPaso] = useState('resumen')
  const [resuelto, setResuelto] = useState(null)
  const [error, setError] = useState('')
  if (!r || r.tipo !== 'Proveedor') return <p>No se encontró la deuda.</p>
  if (r.estado === 'Pagado' && paso === 'resumen')
    return <Navigate to="/deudas" replace />
  function confirmar() {
    if (!iniciarPagoSimulado(r.id, metodo)) {
      setError(
        'No se pudo iniciar. Comprueba el proveedor, el método y el estado de la deuda.',
      )
      return
    }
    setPaso('procesando')
    window.setTimeout(() => {
      if (resultado === 'procesando') return
      setResuelto(resolverPagoSimulado(r.id, resultado))
      setPaso('resultado')
    }, 700)
  }
  function resolver(estado) {
    const respuesta = resolverPagoSimulado(r.id, estado)
    if (!respuesta) {
      setError('Esta operación ya fue resuelta o no está disponible.')
      return
    }
    setResuelto(respuesta)
    setPaso('resultado')
  }
  const procesando = r.transaccion?.estado === 'Procesando'
  return (
    <div className="mx-auto max-w-2xl">
      <Encabezado
        titulo="Pago simulado"
        texto="Operación de demostración sin cargo real."
      />
      <Tarjeta className="space-y-4 p-5">
        <dl className="space-y-2">
          <div>
            Proveedor <strong>{proveedor?.nombre || r.empresa}</strong>
          </div>
          <div>
            Concepto <strong>{r.concepto || r.empresa}</strong>
          </div>
          <div>
            Código <strong>{r.codigo}</strong>
          </div>
          <div>
            Importe <strong>{formatoSoles(r.monto)}</strong>
          </div>
          <div>
            Destino{' '}
            <strong>
              {proveedor
                ? `${proveedor.medio} · ${['Yape', 'Plin'].includes(proveedor.medio) ? proveedor.celular : proveedor.referencia}`
                : 'Registra el proveedor para definir su destino'}
            </strong>
          </div>
          <div>
            Comisión <strong>{formatoSoles(0)}</strong>
          </div>
          <div>
            Total <strong>{formatoSoles(r.monto)}</strong>
          </div>
        </dl>
        {paso === 'resumen' && !procesando && r.estado !== 'Pagado' && (
          <>
            <label className={campo}>
              Método autorizado
              <select
                className={claseInput()}
                value={metodo}
                onChange={(e) => setMetodo(e.target.value)}
              >
                <option value="">Selecciona un método</option>
                {activos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.alias}
                  </option>
                ))}
              </select>
            </label>
            <label className={campo}>
              Resultado de demostración
              <select
                className={claseInput()}
                value={resultado}
                onChange={(e) => setResultado(e.target.value)}
              >
                <option value="aprobado">Aprobado</option>
                <option value="rechazado">Rechazado</option>
                <option value="procesando">En procesamiento</option>
              </select>
            </label>
            <Boton
              variante="primario"
              disabled={!proveedor || !activos.some(item => item.id === metodo)}
              onClick={confirmar}
            >
              Confirmar pago simulado
            </Boton>
            {!activos.length && <p role="status">No hay medios activos. El gerente puede configurar un medio de demostración.</p>}
          </>
        )}
        {procesando && (
          <div role="status" className="rounded-xl bg-pend-bg p-4">
            <p className="font-bold">Pago en procesamiento</p>
            <p>Referencia {r.transaccion.referencia}</p>
            {(paso === 'resumen' || resultado === 'procesando') && (
              <div className="mt-3 flex flex-wrap gap-2">
                <Boton onClick={() => resolver('aprobado')}>
                  Resolver como aprobado
                </Boton>
                <Boton onClick={() => resolver('rechazado')}>
                  Resolver como rechazado
                </Boton>
              </div>
            )}
          </div>
        )}
        {paso === 'resultado' && resuelto && (
          <div role="status" className="rounded-xl bg-slate-100 p-4">
            <p className="font-bold">
              {resuelto.estado === 'Pagado'
                ? 'Pago aprobado · comprobante simulado'
                : 'Pago rechazado'}
            </p>
            <p>Referencia {resuelto.transaccion.referencia}</p>
            <p>
              {resuelto.estado === 'Pagado'
                ? `${resuelto.empresa} · ${formatoSoles(resuelto.monto)} · ${resuelto.pago.medio}`
                : 'La deuda continúa pendiente. Puedes intentar nuevamente.'}
            </p>
            {resuelto.estado !== 'Pagado' && (
              <Boton onClick={() => setPaso('resumen')}>Reintentar</Boton>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="text-venc-tx">
            {error}
          </p>
        )}
        <Boton onClick={() => navegar('/deudas')}>Volver a deudas</Boton>
      </Tarjeta>
    </div>
  )
}
