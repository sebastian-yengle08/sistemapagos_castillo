// Configuración del dispositivo. Todo se guarda localmente (demostración): no hay envío
// de notificaciones al dispositivo ni servicios externos conectados.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserRound, Bell, Palette, Shield, CreditCard, FileText, ChevronLeft, ChevronRight, Sun, Moon, Monitor, Info, KeyRound, Database, Clock3, RotateCcw, Check } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { guardarPreferencias, restablecerDemo } from '../data/store'
import { hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, EncabezadoPagina, Interruptor, claseInput } from '../components/ui'
import { sumarMontos } from '../data/dashboard'
import { useTema } from '../components/useTema'
import './operaciones.css'

const GRUPOS = [
  { titulo: 'Cuenta', items: [['perfil', 'Perfil', 'Rol y acceso', UserRound], ['seguridad', 'Seguridad', 'Sesión y datos locales', Shield]] },
  { titulo: 'Preferencias', items: [['notificaciones', 'Notificaciones', 'Avisos de vencimiento', Bell], ['apariencia', 'Apariencia', 'Tema de la interfaz', Palette]] },
]
const ADMINISTRACION = [
  ['/metodos', 'Medios de pago', 'Gestión de demostración', CreditCard],
  ['/reportes', 'Reportes', 'Consulta y configuración', FileText],
]
const TEMAS = [
  ['light', 'Claro', Sun],
  ['dark', 'Oscuro', Moon],
  ['system', 'Sistema', Monitor],
]

/** Fila de ajuste: texto a la izquierda y control a la derecha (apilado en celular). */
function Ajuste({ icono: Icono, titulo, texto, children }) {
  return (
    <div className="setting-row">
      {Icono && <span className="setting-row-icon" aria-hidden="true"><Icono size={18} /></span>}
      <div className="setting-row-text">
        <strong>{titulo}</strong>
        {texto && <p>{texto}</p>}
      </div>
      {children && <div className="setting-row-control">{children}</div>}
    </div>
  )
}

function CabeceraSeccion({ icono: Icono, titulo, texto }) {
  return (
    <div className="settings-section-head">
      <span className="settings-icon is-large" aria-hidden="true"><Icono size={22} /></span>
      <div>
        <h2>{titulo}</h2>
        <p>{texto}</p>
      </div>
    </div>
  )
}

export function ConfiguracionPage() {
  const { recibos, preferencias = {} } = useDatos()
  const { perfil } = useAuth()
  const [vista, setVista] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [seccion, setSeccion] = useState('perfil')
  const [abierta, setAbierta] = useState(false)
  const [tema, setTema] = useTema()
  const esGerente = perfil === 'gerente'
  const hoy = recibos.filter(r => r.estado !== 'Pagado' && r.fechaLimite === hoyISO())
  const elegir = valor => { setSeccion(valor); setAbierta(true); setVista(false) }

  return (
    <div className={`operations-page settings-page ${abierta ? 'settings-open' : ''}`}>
      <EncabezadoPagina titulo="Configuración" texto="Preferencias de este dispositivo." />
      <div className="settings-shell">
        <nav className="settings-menu" aria-label="Secciones de configuración">
          {GRUPOS.map(grupo => (
            <div key={grupo.titulo} className="settings-group">
              <p className="settings-group-title">{grupo.titulo}</p>
              {grupo.items.map(([valor, etiqueta, descripcion, Icon]) => (
                <button type="button" key={valor} aria-current={seccion === valor ? 'page' : undefined} onClick={() => elegir(valor)}>
                  <span className="settings-icon" aria-hidden="true"><Icon size={18} /></span>
                  <span><strong>{etiqueta}</strong><small>{descripcion}</small></span>
                  <ChevronRight size={17} className="settings-chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          ))}
          {esGerente && (
            <div className="settings-group">
              <p className="settings-group-title">Administración</p>
              {ADMINISTRACION.map(([to, etiqueta, descripcion, Icon]) => (
                <Link key={to} to={to}>
                  <span className="settings-icon" aria-hidden="true"><Icon size={18} /></span>
                  <span><strong>{etiqueta}</strong><small>{descripcion}</small></span>
                  <ChevronRight size={17} className="settings-chevron" aria-hidden="true" />
                </Link>
              ))}
            </div>
          )}
        </nav>

        <div className="settings-content">
          <button type="button" className="back-link settings-back" onClick={() => setAbierta(false)}><ChevronLeft size={18} aria-hidden="true" /> Configuración</button>

          <section className="panel settings-panel" key={seccion}>
            {seccion === 'perfil' && <>
              <CabeceraSeccion icono={UserRound} titulo="Perfil" texto="Información de la sesión actual." />
              <div className="profile-feature">
                <span className="profile-initial" aria-hidden="true">{esGerente ? 'GR' : 'AS'}</span>
                <div>
                  <strong>{esGerente ? 'Gerente' : 'Asistente'}</strong>
                  <p>{esGerente ? 'Consulta y supervisión' : 'Registro y operación diaria'}</p>
                </div>
              </div>
              <div className="settings-rows">
                <Ajuste icono={KeyRound} titulo="Acceso" texto="Ingreso local mediante PIN de 4 dígitos." />
                <Ajuste icono={Database} titulo="Datos" texto="Datos de demostración guardados en este navegador." />
              </div>
            </>}

            {seccion === 'notificaciones' && <>
              <CabeceraSeccion icono={Bell} titulo="Notificaciones" texto="Avisos de vencimiento en la campana del encabezado." />
              <p className="settings-callout"><Info size={16} aria-hidden="true" /> El envío de notificaciones al dispositivo aún no está implementado. Estas preferencias se guardan para cuando esté disponible.</p>
              <div className="settings-rows">
                <Ajuste titulo="Avisos de vencimiento" texto={esGerente ? 'Recibir un resumen de obligaciones que vencen hoy.' : 'Solo el gerente puede cambiar esta preferencia.'}>
                  <Interruptor checked={!!preferencias.notificaciones} disabled={!esGerente} onChange={valor => guardarPreferencias({ notificaciones: valor })}>
                    <span className="sr-only">Avisos de vencimiento</span>
                  </Interruptor>
                </Ajuste>
                <Ajuste titulo="Horario preferido" texto="Hora del resumen diario.">
                  <label className="settings-time">
                    <span className="sr-only">Horario preferido</span>
                    <Clock3 size={17} aria-hidden="true" />
                    <input type="time" disabled={!esGerente} className={claseInput()} value={preferencias.hora || '09:00'} onChange={e => guardarPreferencias({ hora: e.target.value })} />
                  </label>
                </Ajuste>
                <Ajuste titulo="Vista previa" texto="Muestra cómo se vería el resumen de hoy.">
                  <Boton variante="secundario" className="btn-compact" aria-expanded={vista} onClick={() => setVista(!vista)}>{vista ? 'Ocultar' : 'Probar'}</Boton>
                </Ajuste>
              </div>
              {vista && (
                <div role="status" className="notification-preview">
                  <span className="notification-preview-icon" aria-hidden="true"><Bell size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="notification-preview-meta">Pagos Castillo · Vista previa simulada</p>
                    <strong>{hoy.length === 0 ? 'No tienes obligaciones que vencen hoy.' : hoy.length === 1 ? 'Tienes 1 obligación que vence hoy.' : `Tienes ${hoy.length} obligaciones que vencen hoy.`}</strong>
                    {hoy.map(r => <p key={r.id}>{r.empresa} · {formatoSoles(r.monto)}</p>)}
                    {hoy.length > 0 && <p className="notification-preview-total">Total {formatoSoles(sumarMontos(hoy))}</p>}
                  </div>
                </div>
              )}
            </>}

            {seccion === 'apariencia' && <>
              <CabeceraSeccion icono={Palette} titulo="Apariencia" texto="Tema de la interfaz en este dispositivo." />
              <div className="theme-cards" role="radiogroup" aria-label="Tema">
                {TEMAS.map(([valor, etiqueta, Icon]) => (
                  <button key={valor} type="button" role="radio" aria-checked={tema === valor} className={`theme-card theme-${valor}`} onClick={() => setTema(valor)}>
                    <span className="theme-preview" aria-hidden="true">
                      <span className="theme-preview-side" />
                      <span className="theme-preview-main"><i /><i /><i /></span>
                    </span>
                    <span className="theme-card-label">
                      <Icon size={16} aria-hidden="true" /> {etiqueta}
                      {tema === valor && <Check size={16} className="theme-card-check" aria-hidden="true" />}
                    </span>
                  </button>
                ))}
              </div>
              <p className="settings-footnote">«Sistema» sigue la configuración de claro u oscuro del dispositivo.</p>
            </>}

            {seccion === 'seguridad' && <>
              <CabeceraSeccion icono={Shield} titulo="Seguridad" texto="Sesión y datos de este navegador." />
              <div className="settings-rows">
                <Ajuste icono={Clock3} titulo="Bloqueo por inactividad" texto="La sesión de demostración se bloquea tras un periodo sin actividad." />
                <Ajuste icono={RotateCcw} titulo="Restablecer demostración" texto="Vuelve a cargar los datos de prueba de este navegador. Se pierden los cambios realizados.">
                  <Boton variante="peligro" className="btn-compact" onClick={() => { if (window.confirm('¿Restablecer los datos de demostración?')) { restablecerDemo(); setMensaje('Datos de demostración restablecidos.') } }}>Restablecer</Boton>
                </Ajuste>
              </div>
              {mensaje && <p role="status" className="settings-success"><Check size={16} aria-hidden="true" /> {mensaje}</p>}
            </>}
          </section>
        </div>
      </div>
    </div>
  )
}
