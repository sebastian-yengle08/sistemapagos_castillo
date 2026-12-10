import { useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Power, Star } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDatos } from '../data/useDatos'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { Boton, EncabezadoPagina, Tarjeta, Ventana, claseInput } from '../components/ui'

const vacio = { alias: '', tipo: 'tarjeta', marca: 'Visa', ultimos4: '' }
export default function MediosPage() {
  const { perfil } = useAuth()
  const { medios } = useDatos()
  const gerente = perfil === 'gerente'
  const [seleccion, setSeleccion] = useState(null)
  const [direccion, setDireccion] = useState(1)
  const [abierto, setAbierto] = useState(false)
  const [form, setForm] = useState(vacio)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const bloqueo = useRef(false), tactil = useRef(null)
  const indice = Math.max(0, medios.findIndex(m => m.id === seleccion))
  const actual = medios[indice], siguiente = medios.length > 1 ? medios[(indice + 1) % medios.length] : null
  const mover = paso => { if (medios.length > 1) { setDireccion(paso); setSeleccion(medios[(indice + paso + medios.length) % medios.length].id) } }
  async function ejecutar(fn) {
    if (!gerente || bloqueo.current) return false
    bloqueo.current = true; setOcupado(true); setError('')
    try { await fn(); await refrescarDatos({ silencioso: true }); return true }
    catch { setError('No se pudo guardar el medio. Revisa los datos e inténtalo de nuevo.'); return false }
    finally { bloqueo.current = false; setOcupado(false) }
  }
  return <div className="operations-page">
    <EncabezadoPagina titulo="Medios de pago" texto="Metadatos informativos. La vinculación y los pagos directos aún no están disponibles." />
    <div className="wallet-layout"><section className="wallet-stage">
      {actual ? <><div className={`wallet-stack ${direccion < 0 ? 'is-previous' : 'is-next'}`} key={actual.id} onTouchStart={e => { tactil.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }} onTouchEnd={e => { if (!tactil.current) return; const dx = e.changedTouches[0].clientX - tactil.current.x, dy = e.changedTouches[0].clientY - tactil.current.y; tactil.current = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) mover(dx < 0 ? 1 : -1) }}>
        {siguiente && <div className="wallet-back"><span>{siguiente.marca || siguiente.tipo}</span></div>}
        <div className={`wallet-card ${actual.tipo === 'tarjeta' ? '' : 'wallet-digital'}`}><div className="wallet-card-head"><span>Pagos Castillo</span><strong>{actual.marca || actual.tipo}</strong></div>{actual.tipo === 'tarjeta' ? <div className="wallet-chip" /> : <div className="wallet-symbol">◇</div>}<div className="wallet-number">{actual.ultimos4 ? `••••  ••••  ••••  ${actual.ultimos4}` : '••••'}</div><div className="wallet-card-head"><span>{actual.alias}</span><span>{actual.estado === 'activo' ? 'Activo' : 'Inactivo'}</span></div></div>
      </div><div className="wallet-selection"><div><h2>{actual.alias}</h2><p>Solo informativo · sin vinculación</p>{actual.predeterminado && <span className="wallet-default"><Star size={13} /> Predeterminado</span>}</div></div>
      {medios.length > 1 && <div className="wallet-navigation"><button type="button" aria-label="Medio anterior" onClick={() => mover(-1)}><ChevronLeft /></button><span>{indice + 1} / {medios.length}</span><button type="button" aria-label="Medio siguiente" onClick={() => mover(1)}><ChevronRight /></button></div>}</> : <div className="wallet-empty"><h2>Sin medios registrados</h2></div>}
      {gerente && <Boton variante="primario" onClick={() => { setError(''); setAbierto(true) }}>Agregar medio</Boton>}
    </section><Tarjeta className="wallet-list"><h2 className="p-5 text-xl font-bold">Medios registrados</h2>{medios.map(m => <div key={m.id} className="wallet-method-row border-t border-borde p-4"><strong>{m.alias}</strong><p>{m.tipo} · {m.marca || 'Sin marca'} {m.ultimos4 && `· •••• ${m.ultimos4}`}</p><p>{m.estado === 'activo' ? 'Activo' : 'Inactivo'}{m.predeterminado ? ' · Predeterminado' : ''} · Sin vinculación</p>{gerente && <div className="wallet-method-actions mt-3 flex flex-wrap gap-2"><Boton disabled={ocupado} onClick={() => ejecutar(() => operaciones.guardarMedio({ id: m.id, estado: m.estado === 'activo' ? 'inactivo' : 'activo', ...(m.estado === 'activo' ? { predeterminado: false } : {}) }))}><Power size={16} />{m.estado === 'activo' ? 'Desactivar' : 'Activar'}</Boton>{m.estado === 'activo' && !m.predeterminado && <Boton disabled={ocupado} onClick={() => ejecutar(() => operaciones.seleccionarMedio(m.id))}><Star size={16} />Hacer predeterminado</Boton>}</div>}</div>)}{error && !abierto && <p role="alert">{error}</p>}</Tarjeta></div>
    {gerente && <Ventana abierta={abierto} onCerrar={() => !ocupado && setAbierto(false)} titulo="Agregar medio"><h2>Agregar medio</h2><form className="space-y-4" onSubmit={async e => { e.preventDefault(); const datos = { ...form, ultimos4: form.tipo === 'tarjeta' ? form.ultimos4 : null, marca: form.marca || null }; if (await ejecutar(() => operaciones.guardarMedio(datos))) { setForm(vacio); setAbierto(false) } }}>
      <label>Alias<input required minLength={3} maxLength={60} className={claseInput()} value={form.alias} onChange={e => setForm({ ...form, alias: e.target.value })} /></label>
      <label>Tipo<select className={claseInput()} value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })}><option value="tarjeta">Tarjeta</option><option value="billetera">Billetera</option><option value="cuenta">Cuenta</option></select></label>
      <label>Marca<select className={claseInput()} value={form.marca} onChange={e => setForm({ ...form, marca: e.target.value })}>{['Visa', 'Mastercard', 'American Express', 'Yape', 'Plin', 'Otra'].map(x => <option key={x}>{x}</option>)}</select></label>
      {form.tipo === 'tarjeta' && <label>Últimos cuatro dígitos<input required pattern="[0-9]{4}" maxLength={4} inputMode="numeric" className={claseInput()} value={form.ultimos4} onChange={e => setForm({ ...form, ultimos4: e.target.value })} /></label>}
      <p>No ingreses números completos de tarjeta, CVV, contraseñas ni claves.</p>{error && <p role="alert">{error}</p>}<Boton type="submit" variante="primario" disabled={ocupado}>Guardar medio</Boton>
    </form></Ventana>}
  </div>
}
