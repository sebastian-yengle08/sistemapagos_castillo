import { useRef, useState } from 'react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import './operaciones.css'
import {
  guardarMetodo,
} from '../data/store'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { hoyISO, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, EncabezadoPagina, Insignia, Tarjeta, Vacio, Ventana, claseInput } from '../components/ui'
import { ArrowLeft, Building2, CheckCircle2, ChevronLeft, ChevronRight, MousePointerClick, Pencil, Plus, Power, Search, SearchX, Smartphone, Star, Users } from 'lucide-react'
import { estadoVisible } from '../utils/estado'
import { campo, Encabezado } from './Sprint2Common'
import { Link, useLocation } from 'react-router-dom'
import { sumarMontos } from '../data/dashboard'

/** Obligaciones impagas asociadas a un proveedor (mismo criterio de siempre: por id o, en registros antiguos, por nombre). */
function asociadasA(proveedor, recibos) {
  return recibos
    .filter(item => item.estado !== 'Pagado' && item.proveedorId === proveedor.id)
    .sort((a, b) => (a.fechaLimite < b.fechaLimite ? -1 : a.fechaLimite > b.fechaLimite ? 1 : 0))
}
const iniciales = (nombre = '') => nombre.trim().split(/\s+/).slice(0, 2).map(p => p.charAt(0).toUpperCase()).join('') || '?'

export function ProveedoresPage() {
  const fondo = useLocation()
  const { proveedores = [], recibos = [] } = useDatos()
  const { perfil } = useAuth()
  const hoy = hoyISO()
  const vacio = { nombre: '', destino: 'Yape', celular: '', referencia: '' }
  const [form, setForm] = useState(vacio)
  const [busqueda, setBusqueda] = useState('')
  const [seleccion, setSeleccion] = useState(null)
  const [editando, setEditando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [guardandoProveedor, setGuardandoProveedor] = useState(false)
  const envioProveedor = useRef(false)
  const proveedor = proveedores.find(item => item.id === seleccion)
  const asociados = proveedor ? asociadasA(proveedor, recibos) : []
  const vencidas = asociados.filter(item => estadoVisible(item, hoy) === 'Vencido')
  const texto = busqueda.toLowerCase().trim()
  const visibles = proveedores.filter(item => item.nombre.toLowerCase().includes(texto))
  const campoForm = nombre => ({ value: form[nombre] || '', onChange: e => setForm({ ...form, [nombre]: e.target.value }), className: claseInput() })

  async function guardar(evento) {
    evento.preventDefault()
    if (perfil !== 'asistente' || envioProveedor.current) return
    envioProveedor.current = true
    setGuardandoProveedor(true)
    try {
      await operaciones.guardarProveedor(form)
      await refrescarDatos({ silencioso: true })
      setForm(vacio)
      setEditando(false)
      setMensaje('Proveedor guardado.')
    } catch {
      setMensaje('No se pudo guardar el proveedor. Revisa los datos e inténtalo de nuevo.')
    } finally { envioProveedor.current = false; setGuardandoProveedor(false) }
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
            <input type="search" className={claseInput()} value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar por nombre" />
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
                        <small>{item.destino}</small>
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
              <Vacio compacto icono={busqueda ? SearchX : Users} titulo={busqueda ? 'Sin coincidencias' : 'Aún no hay proveedores'} texto={busqueda ? 'Prueba con otro nombre.' : perfil === 'asistente' ? 'Registra un proveedor para asociarlo a sus obligaciones.' : 'Cuando el asistente registre proveedores, aparecerán aquí.'}>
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
                  <p>{proveedor.activo ? 'Activo' : 'Inactivo'}</p>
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
                <span className="provider-channel-icon" aria-hidden="true">{['Yape', 'Plin'].includes(proveedor.destino) ? <Smartphone size={18} /> : <Building2 size={18} />}</span>
                <span className="min-w-0">
                  <small>Medio de recepción</small>
                  <strong>{proveedor.destino}</strong>
                </span>
                <span className="provider-channel-ref">{['Yape', 'Plin'].includes(proveedor.destino) ? proveedor.celular : proveedor.referencia}</span>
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
          <label className={campo}>Medio de recepción<select {...campoForm('destino')}>{['Yape', 'Plin', 'Cuenta bancaria', 'Efectivo', 'Otro'].map(valor => <option key={valor}>{valor}</option>)}</select></label>
          {['Yape', 'Plin'].includes(form.destino) ? <label className={campo}>Celular<input required pattern="[0-9]{9}" {...campoForm('celular')} /></label> : form.destino !== 'Efectivo' && <label className={campo}>Referencia bancaria o financiera<input {...campoForm('referencia')} /></label>}
          {mensaje && <p role="status" className="text-sm text-venc-tx">{mensaje}</p>}
          <Boton type="submit" variante="primario" disabled={guardandoProveedor}>Guardar proveedor</Boton>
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
export { EstadisticasPage, ReportesPage } from './AnaliticaPages'
