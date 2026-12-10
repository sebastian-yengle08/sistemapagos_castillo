import { useRef, useState } from 'react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import './operaciones.css'
import {
  guardarProveedor,
  guardarMetodo,
  guardarPreferencias,
} from '../data/store'
import { hoyISO, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, EncabezadoPagina, Insignia, Tarjeta, Vacio, Ventana, claseInput } from '../components/ui'
import { ArrowLeft, Building2, CheckCircle2, ChevronLeft, ChevronRight, MousePointerClick, Pencil, Plus, Power, Search, SearchX, Smartphone, Star, Users } from 'lucide-react'
import { estadoVisible } from '../utils/estado'
import { sum, tituloMes, campo, Encabezado, Fila } from './Sprint2Common'
import { Link, useLocation } from 'react-router-dom'
import { resumenDashboard, sumarMontos } from '../data/dashboard'

/** Obligaciones impagas asociadas a un proveedor (mismo criterio de siempre: por id o, en registros antiguos, por nombre). */
function asociadasA(proveedor, recibos) {
  return recibos
    .filter(item => item.estado !== 'Pagado' && (item.proveedorId ? item.proveedorId === proveedor.id : item.tipo === 'Proveedor' && item.empresa === proveedor.nombre))
    .sort((a, b) => (a.fechaLimite < b.fechaLimite ? -1 : a.fechaLimite > b.fechaLimite ? 1 : 0))
}
const iniciales = (nombre = '') => nombre.trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || '?'

export function ProveedoresPage() {
  const fondo = useLocation()
  const { proveedores = [], recibos = [] } = useDatos()
  const { perfil } = useAuth()
  const hoy = hoyISO()
  const vacio = { nombre: '', documento: '', medio: 'Yape', celular: '', referencia: '' }
  const [form, setForm] = useState(vacio)
  const [busqueda, setBusqueda] = useState('')
  const [seleccion, setSeleccion] = useState(null)
  const [editando, setEditando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const proveedor = proveedores.find(item => item.id === seleccion)
  const asociados = proveedor ? asociadasA(proveedor, recibos) : []
  const vencidas = asociados.filter(item => estadoVisible(item, hoy) === 'Vencido')
  const texto = busqueda.toLowerCase().trim()
  const visibles = proveedores.filter(item => `${item.nombre} ${item.documento || ''}`.toLowerCase().includes(texto))
  const campoForm = nombre => ({ value: form[nombre] || '', onChange: e => setForm({ ...form, [nombre]: e.target.value }), className: claseInput() })

  function guardar(evento) {
    evento.preventDefault()
    if (perfil !== 'asistente') return
    if (guardarProveedor(form)) {
      setForm(vacio)
      setEditando(false)
      setMensaje('Proveedor guardado.')
    } else {
      setMensaje('No se pudo guardar el proveedor. Revisa los datos e inténtalo de nuevo.')
    }
  }

  return (
    <div className={`operations-page providers-page ${proveedor ? 'has-selection' : ''}`}>
      <EncabezadoPagina titulo="Proveedores" texto="Directorio de proveedores y sus obligaciones pendientes.">
        {perfil === 'asistente' && (
          <Boton variante="primario" onClick={() => { setForm(vacio); setEditando(true); setMensaje('') }}>
            <Plus size={19} aria-hidden="true" /> Nuevo proveedor
          </Boton>
        )}
      </EncabezadoPagina>
      {mensaje && !editando && <p role="status" className="provider-flash"><CheckCircle2 size={18} aria-hidden="true" /> {mensaje}</p>}

      <div className="providers-layout">
        <section className="panel provider-directory reveal" style={{ '--i': 0 }} aria-labelledby="directorio">
          <div className="provider-directory-head">
            <h2 id="directorio" className="panel-title">Directorio</h2>
            <span>{proveedores.length} {proveedores.length === 1 ? 'proveedor' : 'proveedores'}</span>
          </div>
          <label className="search-field">
            <span className="sr-only">Buscar proveedor</span>
            <Search size={18} aria-hidden="true" />
            <input type="search" className={claseInput()} value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por nombre o documento" />
          </label>
          {visibles.length ? (
            <ul className="provider-list">
              {visibles.map(item => {
                const pendientes = asociadasA(item, recibos)
                const atrasadas = pendientes.some(r => estadoVisible(r, hoy) === 'Vencido')
                return (
                  <li key={item.id}>
                    <button type="button" className={`provider-row ${seleccion === item.id ? 'selected' : ''}`} onClick={() => setSeleccion(item.id)} aria-pressed={seleccion === item.id}>
                      <span className="provider-avatar" aria-hidden="true">{iniciales(item.nombre)}</span>
                      <span className="provider-row-main">
                        <strong>{item.nombre}</strong>
                        <small>{item.documento || 'Documento no registrado'} · {item.medio}</small>
                      </span>
                      {pendientes.length > 0 && (
                        <span className={`provider-pill ${atrasadas ? 'is-overdue' : ''}`} title={`${pendientes.length} ${pendientes.length === 1 ? 'obligación pendiente' : 'obligaciones pendientes'}`}>
                          {pendientes.length}<span className="sr-only"> {pendientes.length === 1 ? 'obligación pendiente' : 'obligaciones pendientes'}</span>
                        </span>
                      )}
                      <ChevronRight size={17} className="provider-row-arrow" aria-hidden="true" />
                    </button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <Vacio compacto icono={busqueda ? SearchX : Users} titulo={busqueda ? 'Sin coincidencias' : 'Aún no hay proveedores'} texto={busqueda ? 'Prueba con otro nombre o número de documento.' : perfil === 'asistente' ? 'Registra un proveedor para asociarlo a sus obligaciones.' : 'Cuando el asistente registre proveedores, aparecerán aquí.'}>
              {busqueda && <Boton variante="fantasma" onClick={() => setBusqueda('')}>Limpiar búsqueda</Boton>}
            </Vacio>
          )}
        </section>

        <section className="panel provider-detail reveal" style={{ '--i': 1 }} aria-live="polite" aria-label="Ficha del proveedor">
          {proveedor ? (
            <div className="provider-detail-body" key={proveedor.id}>
              <button type="button" className="back-link provider-back" onClick={() => setSeleccion(null)}>
                <ArrowLeft size={18} aria-hidden="true" /> Directorio
              </button>
              <div className="provider-hero">
                <span className="provider-avatar is-large" aria-hidden="true">{iniciales(proveedor.nombre)}</span>
                <div className="min-w-0 flex-1">
                  <h2>{proveedor.nombre}</h2>
                  <p>{proveedor.documento ? `Documento ${proveedor.documento}` : 'Documento no registrado'}</p>
                </div>
                {perfil === 'asistente' && (
                  <Boton variante="secundario" className="btn-compact" onClick={() => { setForm(proveedor); setEditando(true); setMensaje('') }}>
                    <Pencil size={16} aria-hidden="true" /> Editar
                  </Boton>
                )}
              </div>

              <dl className="provider-stats">
                <div className="is-main">
                  <dt>Pendiente de pago</dt>
                  <dd className="amount">{formatoSoles(sumarMontos(asociados))}</dd>
                </div>
                <div>
                  <dt>Obligaciones</dt>
                  <dd>{asociados.length}</dd>
                </div>
                <div className={vencidas.length ? 'is-overdue' : ''}>
                  <dt>Vencidas</dt>
                  <dd>{vencidas.length}</dd>
                </div>
              </dl>

              <div className="provider-channel">
                <span className="provider-channel-icon" aria-hidden="true">{['Yape', 'Plin'].includes(proveedor.medio) ? <Smartphone size={18} /> : <Building2 size={18} />}</span>
                <span className="min-w-0">
                  <small>Medio de recepción</small>
                  <strong>{proveedor.medio}</strong>
                </span>
                <span className="provider-channel-ref">{['Yape', 'Plin'].includes(proveedor.medio) ? proveedor.celular : proveedor.referencia}</span>
              </div>

              <h3 className="provider-subtitle">Obligaciones pendientes</h3>
              {asociados.length ? (
                <ul className="provider-obligations">
                  {asociados.map(item => {
                    const estado = estadoVisible(item, hoy)
                    return (
                      <li key={item.id}>
                        <Link className={`provider-obligation ${estado === 'Vencido' ? 'is-overdue' : ''}`} to={`/recibos/${item.id}`} state={{ origen: '/proveedores', fondo }}>
                          <span className="min-w-0 flex-1">
                            <strong>{item.concepto || item.empresa}</strong>
                            <small>Vence {formatoFecha(item.fechaLimite)}</small>
                          </span>
                          <span className="provider-obligation-side">
                            <b className="amount">{formatoSoles(item.monto)}</b>
                            <Insignia estado={estado} tamano="sm" />
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <Vacio compacto icono={CheckCircle2} titulo="Sin obligaciones pendientes" texto="Este proveedor no tiene obligaciones por pagar." />
              )}
            </div>
          ) : (
            <Vacio compacto icono={MousePointerClick} titulo="Selecciona un proveedor" texto="Su ficha, medio de recepción y obligaciones pendientes aparecerán aquí." />
          )}
        </section>
      </div>

      {perfil === 'asistente' && <Ventana abierta={editando} onCerrar={() => setEditando(false)} titulo={form.id ? 'Editar proveedor' : 'Nuevo proveedor'}>
        <h2 className="mb-4 font-display text-xl font-bold">{form.id ? 'Editar proveedor' : 'Nuevo proveedor'}</h2>
        <form className="provider-form" onSubmit={guardar}>
          <label className={campo}>Nombre o razón social<input required {...campoForm('nombre')} /></label>
          <label className={campo}>RUC o documento (opcional)<input {...campoForm('documento')} /></label>
          <label className={campo}>Medio de recepción<select {...campoForm('medio')}>{['Yape', 'Plin', 'Cuenta bancaria', 'Cuenta de una plataforma financiera'].map(valor => <option key={valor}>{valor}</option>)}</select></label>
          {['Yape', 'Plin'].includes(form.medio) ? <label className={campo}>Celular<input required {...campoForm('celular')} /></label> : <label className={campo}>Referencia bancaria o financiera<input required {...campoForm('referencia')} /></label>}
          {mensaje && <p role="status" className="text-sm text-venc-tx">{mensaje}</p>}
          <Boton type="submit" variante="primario">Guardar proveedor</Boton>
        </form>
      </Ventana>}
    </div>
  )
}
export function MetodosPage() {
  const { metodos = [] } = useDatos()
  const [seleccion, setSeleccion] = useState(null)
  const [direccion, setDireccion] = useState(1)
  const inicioTactil = useRef(null)
  const [abierto, setAbierto] = useState(false)
  const [errorMetodo, setErrorMetodo] = useState('')
  const activos = metodos.filter(m => m.activo)
  const indiceActivo = Math.max(0, activos.findIndex(m => m.id === seleccion))
  const seleccionado = activos[indiceActivo]
  const siguiente = activos.length > 1 ? activos[(indiceActivo + 1) % activos.length] : null
  const mover = paso => { if (activos.length < 2) return; setDireccion(paso); setSeleccion(activos[(indiceActivo + paso + activos.length) % activos.length].id) }
  const [form, setForm] = useState({
    tipo: 'Tarjeta',
    alias: '',
    marca: '',
    ultimos: '',
    plataforma: '',
    referencia: '',
    activo: true,
    predeterminado: false,
  })
  const f = (nombre) => ({
    value: form[nombre] || '',
    onChange: (e) => setForm({ ...form, [nombre]: e.target.value }),
    className: claseInput(),
  })
  return (
    <div>
      <Encabezado
        titulo="Métodos de pago"
        texto="Configuración ficticia para la demostración."
      />
      <div className="wallet-layout">
        <section className="wallet-stage">
          {seleccionado ? <>
            <div className={`wallet-stack ${direccion < 0 ? 'is-previous' : 'is-next'}`} key={seleccionado.id} onTouchStart={e => { inicioTactil.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }} onTouchEnd={e => { if (!inicioTactil.current) return; const dx = e.changedTouches[0].clientX - inicioTactil.current.x; const dy = e.changedTouches[0].clientY - inicioTactil.current.y; inicioTactil.current = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mover(dx < 0 ? 1 : -1) }}>
              {siguiente && <div className="wallet-back"><span>{siguiente.marca || siguiente.plataforma || siguiente.tipo}</span></div>}
              <div className={`wallet-card ${seleccionado.tipo === 'Tarjeta' ? '' : 'wallet-digital'}`}>
                <div className="wallet-card-head"><span>Pagos Castillo</span><strong>{seleccionado.marca || seleccionado.plataforma || seleccionado.tipo}</strong></div>
                {seleccionado.tipo === 'Tarjeta' ? <div className="wallet-chip" /> : <div className="wallet-symbol" aria-hidden="true">◈</div>}
                <div className="wallet-number">{seleccionado.ultimos ? `••••  ••••  ••••  ${seleccionado.ultimos}` : seleccionado.referencia || '••••'}</div>
                <div className="wallet-card-head"><span>{seleccionado.alias}</span><span>{seleccionado.activo ? 'Activo' : 'Inactivo'}</span></div>
              </div>
            </div>
            <div className="wallet-selection"><div><h2>{seleccionado.alias}</h2><p>Método de demostración · Activo</p>{seleccionado.predeterminado && <span className="wallet-default"><Star size={13} aria-hidden="true" /> Predeterminado</span>}</div></div>
            {activos.length > 1 && <div className="wallet-navigation" aria-label="Navegación de medios"><button type="button" aria-label="Medio anterior" onClick={() => mover(-1)}><ChevronLeft size={20} /></button><div className="wallet-dots">{activos.map((m, i) => <button type="button" key={m.id} aria-label={`Ver medio ${i + 1}: ${m.alias}`} aria-current={i === indiceActivo ? 'true' : undefined} onClick={() => { setDireccion(i < indiceActivo ? -1 : 1); setSeleccion(m.id) }}><span /></button>)}</div><button type="button" aria-label="Medio siguiente" onClick={() => mover(1)}><ChevronRight size={20} /></button></div>}
          </> : <div className="wallet-empty"><h2>Sin medios activos</h2><p>Activa un medio de demostración para utilizarlo en el pago simulado.</p></div>}
          <Boton variante="primario" onClick={() => setAbierto(true)}>Agregar medio ficticio</Boton>
        </section>
        <Ventana abierta={abierto} onCerrar={() => setAbierto(false)} titulo="Agregar medio ficticio" lateral>
          <h2 className="mb-4 text-xl font-bold">Agregar método ficticio</h2>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (/\d{5,}/.test(form.referencia || '')) {
                setErrorMetodo('Usa una referencia enmascarada con un máximo de cuatro dígitos consecutivos.')
                return
              }
              if (guardarMetodo(form)) {
                setForm({
                  tipo: 'Tarjeta',
                  alias: '',
                  marca: '',
                  ultimos: '',
                  plataforma: '',
                  referencia: '',
                  activo: true,
                  predeterminado: false,
                })
                setAbierto(false)
                setErrorMetodo('')
              }
            }}
          >
            <label className={campo}>
              Tipo
              <select {...f('tipo')}>
                <option>Tarjeta</option>
                <option>Billetera digital</option>
              </select>
            </label>
            <label className={campo}>
              Alias
              <input required {...f('alias')} />
            </label>
            {form.tipo === 'Tarjeta' ? (
              <>
                <label className={campo}>
                  Marca
                  <input required {...f('marca')} />
                </label>
                <label className={campo}>
                  Últimos cuatro dígitos ficticios
                  <input
                    required
                    pattern="[0-9]{4}"
                    maxLength={4}
                    inputMode="numeric"
                    {...f('ultimos')}
                  />
                </label>
              </>
            ) : (
              <>
                <label className={campo}>
                  Plataforma
                  <input required {...f('plataforma')} />
                </label>
                <label className={campo}>
                  Referencia enmascarada
                  <input required {...f('referencia')} />
                </label>
                <label className={campo}>
                  Saldo simulado opcional
                  <input type="number" min="0" step="0.01" {...f('saldo')} />
                </label>
              </>
            )}
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={form.predeterminado}
                onChange={(e) =>
                  setForm({ ...form, predeterminado: e.target.checked })
                }
              />{' '}
              Usar como predeterminado
            </label>
            <Boton type="submit" variante="primario">
              Agregar método
            </Boton>
            {errorMetodo && <p role="alert" className="text-venc-tx">{errorMetodo}</p>}
          </form>
        </Ventana>
        <Tarjeta className="wallet-list">
          <h2 className="p-5 text-xl font-bold">Métodos configurados</h2>
          {metodos.map((m) => (
            <div key={m.id} className="wallet-method-row border-t border-borde p-4">
              <div className="flex justify-between gap-2">
                <div>
                  <strong>{m.alias}</strong>
                  <p className="text-sm text-suave">
                    {m.tipo} · {m.marca || m.plataforma} ·{' '}
                    {m.ultimos ? `•••• ${m.ultimos}` : m.referencia}
                  </p>
                  <p className="text-sm">
                    {m.activo ? 'Activo' : 'Inactivo'}
                    {m.saldo && ` · Saldo simulado ${formatoSoles(m.saldo)}`}
                  </p>
                  {m.predeterminado && <span className="wallet-default"><Star size={13} aria-hidden="true" /> Predeterminado</span>}
                </div>
              </div>
              <div className="wallet-method-actions mt-3 flex flex-wrap gap-2">
                <Boton
                  variante={m.activo ? 'destructive' : 'activar'}
                  className="btn-compact"
                  onClick={() => guardarMetodo({ ...m, activo: !m.activo })}
                >
                  <Power size={16} aria-hidden="true" />{m.activo ? 'Desactivar' : 'Activar'}
                </Boton>
                {m.activo && !m.predeterminado && (
                  <Boton
                    variante="activar"
                    className="btn-compact"
                    onClick={() =>
                      guardarMetodo({ ...m, predeterminado: true })
                    }
                  >
                    <Star size={16} aria-hidden="true" />Hacer predeterminado
                  </Boton>
                )}
              </div>
            </div>
          ))}
        </Tarjeta>
      </div>
    </div>
  )
}
export function EstadisticasPage() {
  const { recibos } = useDatos()
  const hoy = hoyISO()
  const { meses } = resumenDashboard(recibos, hoy)
  const [mes, setMes] = useState(meses[11].mes)
  const seleccion = meses.find(item => item.mes === mes)
  const maximo = Math.max(1, ...meses.map(item => item.total))
  const periodo = recibos.filter(recibo => recibo.fechaLimite.startsWith(mes))
  const pendientes = periodo.filter(recibo => recibo.estado !== 'Pagado')
  const categorias = ['Servicio','Proveedor','Impuesto','Préstamo'].map((tipo, i) => ({ tipo, color: ['#0866f5','#48a3ff','#153b78','#9bbce8'][i], valor: sumarMontos(periodo.filter(r => r.tipo === tipo)) }))
  const totalCategorias = categorias.reduce((total, item) => total + item.valor, 0)
  let acumulado = 0
  const segmentos = categorias.map(item => { const inicio = acumulado; acumulado += totalCategorias ? item.valor / totalCategorias * 100 : 0; return `${item.color} ${inicio}% ${acumulado}%` }).join(',')
  return <div className="panorama">
    <Encabezado titulo="Panorama financiero" texto="Obligaciones por fecha de vencimiento durante los últimos 12 meses.">
      <Link className="text-link" to="/reportes">Consultar reportes →</Link>
    </Encabezado>
    <section className="panel panorama-chart">
      <div className="panel-title"><div><h2>Evolución de obligaciones</h2><p>Importes en soles · selecciona un mes</p></div><strong>{formatoSoles(seleccion?.total)}</strong></div>
      <div className="panorama-plot">
        <div className="panorama-axis">{[1,.75,.5,.25,0].map(v => <span key={v}>{formatoSoles(maximo*v)}</span>)}</div>
        <div className="bar-chart panorama-bars">{meses.map(item => <button type="button" key={item.mes} data-mes={item.mes} onClick={() => setMes(item.mes)} aria-label={`${tituloMes(item.mes)}: ${formatoSoles(item.total)}`} aria-pressed={mes === item.mes} title={`${tituloMes(item.mes)} · ${formatoSoles(item.total)}`}><span className="bar" style={{height:`${Math.max(1,item.total/maximo*100)}%`}} /><small>{item.mes.slice(5)}/{item.mes.slice(2,4)}</small></button>)}</div>
      </div>
      <label className="month-select">Mes <select value={mes} onChange={event => setMes(event.target.value)}>{meses.map(item => <option value={item.mes} key={item.mes}>{tituloMes(item.mes)}</option>)}</select></label>
    </section>
    <div className="panorama-summary">
      {[['Total del mes',seleccion?.total],['Pendiente',sumarMontos(pendientes)],['Liquidado',sumarMontos(periodo.filter(item => item.estado === 'Pagado'))],['Vencido',sumarMontos(pendientes.filter(item => item.fechaLimite < hoy))]].map(([label,value]) => <section className="panel" key={label}><p className="panel-label">{label}</p><strong>{formatoSoles(value)}</strong></section>)}
    </div>
    <div className="dashboard-grid lower">
      <section className="panel"><div className="panel-title"><div><h2>Obligaciones pendientes</h2><p>{tituloMes(mes)}</p></div><Link className="text-link" to="/deudas">Ver todas →</Link></div>{pendientes.length ? pendientes.map(r => <Fila key={r.id} r={r} />) : <p className="empty">No hay obligaciones pendientes en este mes.</p>}</section>
      <section className="panel"><h2>Distribución por categoría</h2><div className="category-chart"><div className="category-donut" role="img" aria-label={`Total ${formatoSoles(totalCategorias)}`} style={{ background: totalCategorias ? `conic-gradient(${segmentos})` : 'var(--pc-line)' }} /><div className="category-legend">{categorias.map(item => <div className="category-row" key={item.tipo}><span><i style={{background:item.color}} />{item.tipo}</span><strong>{formatoSoles(item.valor)}</strong></div>)}</div></div></section>
    </div>
  </div>
}

// PDF simple, generado íntegramente en el navegador con fuente estándar.
function descargarPdf(lineas, nombre) {
  const ascii = (texto) =>
    Array.from(String(texto), (caracter) => {
      const codigo = caracter.charCodeAt(0)
      if (codigo >= 160 && codigo <= 255)
        return `\${codigo.toString(8).padStart(3, '0')}`
      if (codigo < 32 || codigo > 126) return '?'
      return /[\\()]/.test(caracter) ? `\${caracter}` : caracter
    }).join('')
  const envueltas = lineas.flatMap(
    (linea) => String(linea).match(/.{1,85}/gu) || [''],
  )
  const paginas = []
  for (let i = 0; i < envueltas.length; i += 45)
    paginas.push(envueltas.slice(i, i + 45))
  const objetos = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]
  const refs = []
  paginas.forEach((lineasPagina, indice) => {
    const paginaId = objetos.length + 1
    const contenidoId = paginaId + 1
    refs.push(`${paginaId} 0 R`)
    const encabezado = `0.03 0.35 0.80 rg 0 810 595 32 re f 1 1 1 RG 1.2 w 20 818 m 20 829 l 23 829 l 23 832 l 26 832 l 26 829 l 29 829 l 29 832 l 32 832 l 32 829 l 35 829 l 35 818 l h S 1 1 1 rg BT /F1 12 Tf 45 821 Td (PAGOS CASTILLO) Tj ET 0 0 0 rg`
    const pie = `BT /F1 9 Tf 45 25 Td (Demostracion local) Tj 455 0 Td (Pagina ${indice + 1} de ${paginas.length}) Tj ET`
    const contenido = `${encabezado} BT /F1 10 Tf 45 785 Td 15 TL ${lineasPagina.map((linea) => `(${ascii(linea)}) Tj T*`).join(' ')} ET ${pie}`
    objetos.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contenidoId} 0 R >>`,
    )
    objetos.push(
      `<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`,
    )
  })
  objetos[1] = `<< /Type /Pages /Count ${refs.length} /Kids [${refs.join(' ')}] >>`
  let archivo = '%PDF-1.4\n'
  const posiciones = [0]
  objetos.forEach((o, i) => {
    posiciones.push(archivo.length)
    archivo += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xref = archivo.length
  archivo += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posiciones
    .slice(1)
    .map((n) => `${String(n).padStart(10, '0')} 00000 n \n`)
    .join(
      '',
    )}trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  const url = URL.createObjectURL(
    new Blob([archivo], { type: 'application/pdf' }),
  )
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  enlace.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function ReportesPage() {
  const { recibos, preferencias = {} } = useDatos()
  const [mes, setMes] = useState(hoyISO().slice(0, 7))
  const [correo, setCorreo] = useState(preferencias.correo || '')
  const [mensaje, setMensaje] = useState('')
  const [selectorAbierto, setSelectorAbierto] = useState(false)
  const actual = hoyISO().slice(0, 7)
  const fechas = recibos.flatMap(r => [r.fechaLimite, r.pago?.fecha]).filter(fecha => /^\d{4}-\d{2}-\d{2}$/.test(fecha || '') && fecha.slice(0, 7) <= actual)
  const minimo = fechas.length ? fechas.sort()[0].slice(0, 7) : actual
  const [anioSelector, setAnioSelector] = useState(Number(actual.slice(0, 4)))
  const periodoValido = /^\d{4}-(0[1-9]|1[0-2])$/.test(mes) && mes >= minimo && mes <= actual
  const periodo = periodoValido ? recibos.filter((r) => r.fechaLimite.startsWith(mes)) : []
  const pagadas = periodoValido ? recibos.filter((r) => r.estado === 'Pagado' && r.pago?.fecha?.slice(0, 7) === mes) : []
  const pendientes = periodo.filter((r) => r.estado !== 'Pagado')
  const totalPagado = pagadas.reduce((total, r) => total + Number(r.pago?.monto ?? r.monto), 0)
  function pdf() {
    if (!periodoValido) return
    const lineas = [
      'PAGOS CASTILLO - REPORTE MENSUAL',
      `Periodo: ${mes}`,
      `Generado: ${hoyISO()}`,
      `Obligaciones por vencimiento: S/ ${sum(periodo).toFixed(2)}`,
      `Pagos por fecha efectiva: S/ ${totalPagado.toFixed(2)}`,
      `Total pendiente: S/ ${sum(pendientes).toFixed(2)}`,
      `Obligaciones liquidadas en el periodo: ${pagadas.length}`,
      ...['Servicio', 'Proveedor', 'Impuesto', 'Préstamo'].map(tipo => `${tipo}: S/ ${sum(periodo.filter(r => r.tipo === tipo)).toFixed(2)}`),
      '',
      'DETALLE DE PAGOS POR FECHA EFECTIVA',
      '',
    ]
    pagadas.forEach((r) => {
      lineas.push(
        `${r.empresa} | ${r.tipo} | S/ ${Number(r.monto).toFixed(2)} | ${r.estado}`,
        ...(r.concepto ? [`Concepto: ${r.concepto}`] : []),
        ...(r.pago ? [`Importe pagado: S/ ${Number(r.pago.monto ?? r.monto).toFixed(2)}`] : []),
        `Vence: ${r.fechaLimite} | Pago: ${r.pago?.fecha || '-'} | Medio: ${r.pago?.medio || '-'}${r.pago?.simulado ? ' (simulado)' : ''}`,
        `Referencia del comprobante: ${r.pago?.referencia || '-'}`,
        '',
      )
    })
    descargarPdf(lineas, `reporte-pagos-castillo-${mes}.pdf`)
  }
  return (
    <div>
      <Encabezado
        titulo="Reportes mensuales"
        texto="Obligaciones por vencimiento y pagos por fecha efectiva."
      />
      <div className="flex flex-wrap items-end gap-3">
        <div className="period-anchor">
        <Boton onClick={() => setSelectorAbierto(!selectorAbierto)} aria-expanded={selectorAbierto} aria-controls="period-picker">{tituloMes(mes)} · {mes === actual ? 'Periodo parcial' : 'Mes cerrado'} ▾</Boton>
        {selectorAbierto && <div id="period-picker" className="period-picker" aria-label="Seleccionar periodo">
          <div className="period-year"><button type="button" aria-label="Año anterior" disabled={anioSelector <= Number(minimo.slice(0,4))} onClick={() => setAnioSelector(anioSelector - 1)}>‹</button><strong>{anioSelector}</strong><button type="button" aria-label="Año siguiente" disabled={anioSelector >= Number(actual.slice(0,4))} onClick={() => setAnioSelector(anioSelector + 1)}>›</button></div>
          <div className="period-months">{Array.from({length:12}, (_, i) => {
            const value = `${anioSelector}-${String(i + 1).padStart(2,'0')}`
            return <button type="button" key={value} disabled={value < minimo || value > actual} aria-pressed={mes === value} onClick={() => { setMes(value); setSelectorAbierto(false) }}>{tituloMes(value).split(' ')[0].slice(0,3)}</button>
          })}</div>
          <p>{tituloMes(mes)} · {mes === actual ? 'Periodo parcial' : 'Mes cerrado'}</p>
        </div>}
        </div>
        <Boton variante="primario" disabled={!periodoValido} onClick={pdf}>
          Descargar PDF
        </Boton>
      </div>
      <div className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ['Total obligaciones', sum(periodo)],
          ['Pagos efectuados en el mes', totalPagado],
          ['Total pendiente', sum(pendientes)],
        ].map(([t, v]) => (
          <Tarjeta key={t} className="p-4">
            <p className="text-sm text-suave">{t}</p>
            <strong>{formatoSoles(v)}</strong>
          </Tarjeta>
        ))}
      </div>
      <Tarjeta className="mb-5">
        <h2 className="p-4 text-xl font-bold capitalize">
          {periodoValido && tituloMes(mes)}
        </h2>
        {periodo.length ? (
          periodo.map((r) => (
            <div key={r.id} className="border-t border-borde p-4">
              <div className="flex flex-wrap justify-between">
                <strong>
                  {r.empresa} · {r.tipo}
                </strong>
                <strong>
                  {formatoSoles(r.monto)} · {r.estado}
                </strong>
              </div>
              {r.concepto && <p className="text-sm">Concepto · {r.concepto}</p>}
              <p className="text-sm text-suave">
                Vence {formatoFecha(r.fechaLimite)}
                {r.pago &&
                  ` · Pagado ${formatoFecha(r.pago.fecha)} · ${formatoSoles(r.pago.monto ?? r.monto)} · ${r.pago.medio}${r.pago.simulado ? ' · Pago simulado' : ''} · Referencia ${r.pago.referencia || 'sin referencia'}`}
              </p>
              {r.pago?.foto && (
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-brand">Ver voucher</summary>
                  <img className="mt-2 max-h-64 max-w-full rounded-xl" src={r.pago.foto} alt={`Voucher de ${r.empresa}`} />
                </details>
              )}
            </div>
          ))
        ) : (
          <p className="p-4">{periodoValido ? 'No hay obligaciones en este periodo.' : 'Selecciona un periodo para visualizar el reporte.'}</p>
        )}
      </Tarjeta>
      <Tarjeta className="mb-5">
        <h2 className="p-4 text-xl font-bold">Pagos efectuados en el mes</h2>
        {pagadas.length ? pagadas.map(r => <div className="border-t border-borde p-4" key={r.id}><strong>{r.empresa} · {formatoSoles(r.pago?.monto ?? r.monto)}</strong><p className="text-sm text-suave">Pago {formatoFecha(r.pago.fecha)} · Vence {formatoFecha(r.fechaLimite)} · {r.pago.medio} · {r.pago.referencia || 'Sin referencia'}{r.pago.simulado ? ' · Simulado' : ''}</p></div>) : <p className="p-4">No hay pagos en este periodo.</p>}
      </Tarjeta>
      <Tarjeta className="space-y-3 p-5">
        <h2 className="text-xl font-bold">Envío por correo simulado</h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            guardarPreferencias({ correo })
            setMensaje('Correo guardado en este dispositivo.')
          }}
        >
          <label className={campo}>
            Correo destinatario
            <input
              type="email"
              required
              className={claseInput()}
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
            />
          </label>
          <Boton type="submit">Guardar correo</Boton>
          <Boton
            disabled={!preferencias.correo}
            onClick={() =>
              setMensaje(
                `Envío simulado a ${preferencias.correo}. No se envió ningún correo.`,
              )
            }
          >
            Simular envío
          </Boton>
        </form>
        <p className="text-sm text-suave">
          Envío automático mensual propuesto. Fecha y hora pendientes de
          validación.
        </p>
        <p role="status">{mensaje}</p>
      </Tarjeta>
    </div>
  )
}
