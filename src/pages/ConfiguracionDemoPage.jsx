import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserRound, Bell, Palette, Shield, CreditCard, FileText, ChevronLeft, ChevronRight } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { guardarPreferencias, restablecerDemo } from '../data/store'
import { hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, claseInput } from '../components/ui'
import { sumarMontos } from '../data/dashboard'
import ControlTema from '../components/ControlTema'
import { useTema } from '../components/useTema'
import './operaciones.css'

const secciones = [
  ['perfil', 'Perfil', 'Información de tu cuenta', UserRound],
  ['notificaciones', 'Notificaciones', 'Preferencias de avisos', Bell],
  ['apariencia', 'Apariencia', 'Tema de la interfaz', Palette],
  ['seguridad', 'Seguridad', 'Sesión y datos locales', Shield],
]

export function ConfiguracionPage() {
  const { recibos, preferencias = {} } = useDatos()
  const { perfil } = useAuth()
  const [vista, setVista] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [seccion, setSeccion] = useState('perfil')
  const [abierta, setAbierta] = useState(false)
  const [tema, setTema] = useTema()
  const hoy = recibos.filter(r => r.estado !== 'Pagado' && r.fechaLimite === hoyISO())
  const elegir = valor => { setSeccion(valor); setAbierta(true) }

  return (
    <div className={`operations-page settings-page ${abierta ? 'settings-open' : ''}`}>
      <div className="operations-heading"><p className="operations-eyebrow">TU ESPACIO</p><h1 className="operations-title">Configuración</h1><p className="operations-subtitle">Administra tus preferencias en este dispositivo.</p></div>
      <div className="settings-layout premium-settings">
        <nav className="settings-nav settings-menu" aria-label="Secciones de configuración">
          {secciones.map(([valor, etiqueta, descripcion, Icon]) => <button type="button" key={valor} aria-current={seccion === valor ? 'page' : undefined} onClick={() => elegir(valor)}><span className="settings-icon"><Icon size={19} /></span><span><strong>{etiqueta}</strong><small>{descripcion}</small></span><ChevronRight size={18} /></button>)}
          {perfil === 'gerente' && <><Link to="/metodos"><span className="settings-icon"><CreditCard size={19} /></span><span><strong>Medios de pago</strong><small>Gestión de demostración</small></span><ChevronRight size={18} /></Link><Link to="/reportes"><span className="settings-icon"><FileText size={19} /></span><span><strong>Reportes</strong><small>Consulta y configuración</small></span><ChevronRight size={18} /></Link></>}
        </nav>
        <div className="settings-content">
          <button className="settings-back" onClick={() => setAbierta(false)}><ChevronLeft size={18} /> Configuración</button>
          {seccion === 'perfil' && <section className="operations-panel settings-panel"><p className="operations-eyebrow">CUENTA</p><h2>Tu perfil</h2><div className="profile-feature"><span className="profile-initial">{perfil === 'gerente' ? 'GR' : 'AS'}</span><div><strong>{perfil === 'gerente' ? 'Gerente' : 'Asistente'}</strong><p>Acceso local mediante PIN</p></div></div><p className="operations-note">Esta sesión utiliza datos de demostración en este dispositivo.</p></section>}
          {seccion === 'apariencia' && <section className="operations-panel settings-panel"><p className="operations-eyebrow">PREFERENCIAS</p><h2>Apariencia</h2><p className="operations-subtitle">Selecciona el tema de este dispositivo.</p><div className="settings-control"><ControlTema theme={tema} setTheme={setTema} /></div></section>}
          {seccion === 'seguridad' && <section className="operations-panel settings-panel"><p className="operations-eyebrow">SESIÓN</p><h2>Seguridad</h2><p className="operations-subtitle">La sesión de demostración se bloquea tras un periodo de inactividad.</p><div className="settings-divider"><h3>Datos de demostración</h3><p className="operations-subtitle">Restablece los datos de prueba de este navegador.</p><Boton onClick={() => { if (window.confirm('¿Restablecer los datos de demostración?')) { restablecerDemo(); setMensaje('Datos de demostración restablecidos.') } }}>Restablecer demostración</Boton><p role="status">{mensaje}</p></div></section>}
          {seccion === 'notificaciones' && <section className="operations-panel settings-panel"><p className="operations-eyebrow">AVISOS</p><h2>Notificaciones</h2><p className="operations-note">Vista previa simulada. El envío al dispositivo está pendiente de implementación.</p><div className="settings-divider"><label className="settings-check"><input type="checkbox" disabled={perfil !== 'gerente'} checked={!!preferencias.notificaciones} onChange={e => guardarPreferencias({ notificaciones: e.target.checked })} /> Activar avisos de vencimiento</label><label className="settings-time">Horario preferido<input type="time" disabled={perfil !== 'gerente'} className={claseInput()} value={preferencias.hora || '09:00'} onChange={e => guardarPreferencias({ hora: e.target.value })} /></label><Boton onClick={() => setVista(!vista)}>Probar vista previa</Boton></div>
            {vista && <div role="status" className="notification-preview"><strong>Vista previa simulada</strong><p>{hoy.length === 0 ? 'No tienes deudas que vencen hoy.' : hoy.length === 1 ? 'Tienes 1 deuda que vence hoy.' : `Tienes ${hoy.length} deudas que vencen hoy.`}</p>{hoy.map(r => <p key={r.id}>{r.empresa} · {formatoSoles(r.monto)}</p>)}<strong>Total {formatoSoles(sumarMontos(hoy))}</strong></div>}
          </section>}
        </div>
      </div>
    </div>
  )
}
