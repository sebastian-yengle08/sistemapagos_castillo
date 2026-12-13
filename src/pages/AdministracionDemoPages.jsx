import { useRef, useState } from 'react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import './operaciones.css'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { hoyISO, formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, EncabezadoPagina, Insignia, Tarjeta, Vacio, Ventana, claseInput } from '../components/ui'
import { ArrowLeft, Building2, CheckCircle2, ChevronLeft, ChevronRight, MousePointerClick, Pencil, Plus, Power, Search, SearchX, Smartphone, Star, Users } from 'lucide-react'
import { estadoVisible } from '../utils/estado'
import { campo, Encabezado } from './Sprint2Common'
import { Link, useLocation } from 'react-router-dom'
import { sumarMontos } from '../data/dashboard'

/** Obligaciones impagas asociadas mediante la referencia al proveedor. */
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
  const vacio = { nombre: '', destino: 'Cuenta bancaria', documento: '', correo: '', telefono: '' }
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

  async function cambiarEstado() {
    if (perfil !== 'asistente' || envioProveedor.current || !proveedor) return
    envioProveedor.current = true
    setGuardandoProveedor(true)
    try {
      await operaciones.guardarProveedor({ id: proveedor.id, activo: !proveedor.activo })
      await refrescarDatos({ silencioso: true })
      setMensaje(proveedor.activo ? 'Proveedor desactivado.' : 'Proveedor reactivado.')
    } catch { setMensaje('No se pudo cambiar el estado del proveedor.') }
    finally { envioProveedor.current = false; setGuardandoProveedor(false) }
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
                {perfil === 'asistente' && <Boton disabled={guardandoProveedor} onClick={cambiarEstado}>{proveedor.activo ? 'Desactivar' : 'Reactivar'}</Boton>}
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

              <dl className="mt-4 space-y-1 text-sm">
                {proveedor.documento && <div><dt className="inline font-semibold">Documento: </dt><dd className="inline">{proveedor.documento}</dd></div>}
                {proveedor.correo && <div><dt className="inline font-semibold">Correo: </dt><dd className="inline">{proveedor.correo}</dd></div>}
                {proveedor.telefono && <div><dt className="inline font-semibold">Teléfono: </dt><dd className="inline">{proveedor.telefono}</dd></div>}
              </dl>

              <div className="provider-channel">
                <span className="provider-channel-icon" aria-hidden="true">{['Yape', 'Plin'].includes(proveedor.destino) ? <Smartphone size={18} /> : <Building2 size={18} />}</span>
                <span className="min-w-0">
                  <small>Medio de recepción</small>
                  <strong>{proveedor.destino}</strong>
                </span>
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
          <label className={campo}>Documento (DNI o RUC, opcional)<input inputMode="numeric" maxLength={11} pattern="[0-9]{8}|[0-9]{11}" title="Ingresa 8 dígitos para DNI o 11 para RUC" {...campoForm('documento')} /></label>
          <label className={campo}>Correo electrónico (opcional)<input type="email" maxLength={254} {...campoForm('correo')} /></label>
          <label className={campo}>Teléfono (opcional)<input type="tel" maxLength={16} pattern="\+?[0-9]{7,15}" title="Ingresa de 7 a 15 dígitos, con + opcional" {...campoForm('telefono')} /></label>
          <label className={campo}>Medio de recepción<select {...campoForm('destino')}>{['Yape', 'Plin'].includes(form.destino) && <option value={form.destino} disabled>{form.destino} (histórico)</option>}{['Cuenta bancaria', 'Efectivo', 'Otro'].map(valor => <option key={valor}>{valor}</option>)}</select></label>
          {['Yape', 'Plin'].includes(form.destino) && <p className="text-sm text-suave">El destino histórico se conserva.</p>}
          {mensaje && <p role="status" className="text-sm text-venc-tx">{mensaje}</p>}
          <Boton type="submit" variante="primario" disabled={guardandoProveedor}>Guardar proveedor</Boton>
        </form>
      </Ventana>}
    </div>
  )
}
export { EstadisticasPage, ReportesPage } from './AnaliticaPages'
