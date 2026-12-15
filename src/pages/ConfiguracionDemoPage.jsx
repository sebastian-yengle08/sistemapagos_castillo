// Configuración: perfil, preferencias (en Supabase), avisos al dispositivo (Web Push) y apariencia de este dispositivo.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { UserRound, Bell, Palette, Shield, CreditCard, FileText, ChevronLeft, ChevronRight, Sun, Moon, Monitor, Info, KeyRound, Database, Clock3, RotateCcw, Check } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, EncabezadoPagina, Interruptor, claseInput } from '../components/ui'
import { sumarMontos } from '../data/dashboard'
import { useTema } from '../components/useTema'
import AvisosDispositivo from '../components/AvisosDispositivo'
import { configDirecto } from '../pagoDirecto/cliente'
import { SolicitudesGerente } from '../pagoDirecto/Solicitudes'
import { HORA_AVISO_PUSH } from '../config/constantes'
import './operaciones.css'

const GRUPOS = [
  { titulo: 'Cuenta', items: [['perfil', 'Perfil', 'Rol y acceso', UserRound], ['seguridad', 'Seguridad', 'Sesión y datos locales', Shield]] },
  { titulo: 'Preferencias', items: [['notificaciones', 'Notificaciones', 'Avisos de vencimiento', Bell], ['apariencia', 'Apariencia', 'Tema de la interfaz', Palette]] },
]
const ADMINISTRACION = [
  ['/metodos', 'Medios de pago', 'Metadatos registrados', CreditCard],
  ['/dashboard', 'Reportes', 'Descarga y envío desde el Resumen', FileText],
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
  const { recibos, preferencias: datosPreferencias } = useDatos()
  const preferencias = datosPreferencias ?? {}
  const { perfil } = useAuth()
  const [vista, setVista] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [seccion, setSeccion] = useState('perfil')
  const [abierta, setAbierta] = useState(false)
  const [tema, setTema] = useTema()
  const [correo, setCorreo] = useState(preferencias.correo_reportes ?? '')
  const [guardando, setGuardando] = useState(false)
  const bloqueo = useRef(false)
  const [cuentas, setCuentas] = useState(null)
  const esGerente = perfil === 'gerente'
  const hoy = recibos.filter(r => r.estado !== 'Pagado' && r.fechaLimite === hoyISO())
  const elegir = valor => { setSeccion(valor); setAbierta(true); setVista(false) }
  useEffect(() => {
    if (seccion !== 'usuarios' || !esGerente) return undefined
    let activo = true
    operaciones.listarCuentas().then(c => { if (activo) setCuentas(c) }).catch(() => { if (activo) setCuentas(false) })
    return () => { activo = false }
  }, [seccion, esGerente])
  async function guardarPreferencias(cambios) {
    if (!esGerente || bloqueo.current) return
    bloqueo.current = true; setGuardando(true); setMensaje('')
    try { await operaciones.guardarPreferencias(cambios); await refrescarDatos({ silencioso: true }); setMensaje('Preferencias guardadas.') }
    catch { setMensaje('No se pudieron guardar las preferencias. Revisa los datos e inténtalo de nuevo.') }
    finally { bloqueo.current = false; setGuardando(false) }
  }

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
              <button type="button" onClick={() => elegir('usuarios')}><span className="settings-icon"><UserRound size={18} /></span><span><strong>Usuarios</strong><small>Consulta de cuentas</small></span><ChevronRight size={17} /></button>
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
                <Ajuste icono={KeyRound} titulo="Acceso" texto="Autenticación mediante Supabase Auth." />
                <Ajuste icono={Database} titulo="Datos" texto="Datos financieros almacenados en Supabase." />
              </div>
            </>}

            {seccion === 'notificaciones' && <>
              <CabeceraSeccion icono={Bell} titulo="Notificaciones" texto="Avisos de vencimiento en la campana y en tus dispositivos." />
              <p className="settings-callout"><Info size={16} aria-hidden="true" /> Al activar este dispositivo se envía un aviso si los avisos generales están habilitados y hay obligaciones pendientes que vencen hoy; si no hay vencimientos elegibles, se envía una confirmación de activación. Los avisos diarios no requieren mantener abierta la aplicación.</p>
              <div className="settings-rows">
                {esGerente ? (
                  <Ajuste titulo="Avisos de vencimiento" texto="Enviar a gerente y asistentes un aviso de las obligaciones que vencen hoy.">
                    <Interruptor checked={!!preferencias.notificaciones} disabled={guardando} onChange={valor => guardarPreferencias({ notificaciones: valor })}>
                      <span className="sr-only">Avisos de vencimiento</span>
                    </Interruptor>
                  </Ajuste>
                ) : (
                  <Ajuste titulo="Avisos de vencimiento" texto="El gerente decide si se envían. Activa este dispositivo para recibirlos." />
                )}
                <Ajuste icono={Clock3} titulo="Aviso automático diario" texto={`Se programa diariamente desde las ${HORA_AVISO_PUSH} (hora de Lima). Al activar un dispositivo, la consulta es inmediata a cualquier hora.`} />
                <AvisosDispositivo />
                {esGerente && <>
                  <Ajuste titulo="Vista previa" texto="Muestra cómo se vería el resumen de hoy.">
                    <Boton variante="secundario" className="btn-compact" aria-expanded={vista} onClick={() => setVista(!vista)}>{vista ? 'Ocultar' : 'Probar'}</Boton>
                  </Ajuste>
                  <form onSubmit={e => { e.preventDefault(); guardarPreferencias({ correo_reportes: correo.trim() || null }) }}><label>Correo para reportes<input type="email" maxLength={254} className={claseInput()} value={correo} onChange={e => setCorreo(e.target.value)} /></label><Boton type="submit" disabled={guardando}>Guardar correo</Boton></form>
                </>}
              </div>
              <p className="settings-footnote">Los avisos de vencimiento dependen de la preferencia general y del permiso del dispositivo. La pantalla de bloqueo no muestra importes ni empresas. La entrega depende del navegador, del sistema y de la conexión.</p>
              {mensaje && <p role="status">{mensaje}</p>}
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
              {/* Solo gerente: aparece únicamente cuando un asistente pulsó Pagar y hay solicitudes abiertas. */}
              {esGerente && configDirecto.ok && <SolicitudesGerente />}
            </>}

            {seccion === 'seguridad' && <>
              <CabeceraSeccion icono={Shield} titulo="Seguridad" texto="Sesión y datos de este navegador." />
              <div className="settings-rows">
                <Ajuste icono={Clock3} titulo="Bloqueo por inactividad" texto="La sesión se cierra tras un periodo sin actividad." />
              </div>
              {mensaje && <p role="status" className="settings-success"><Check size={16} aria-hidden="true" /> {mensaje}</p>}
            </>}
            {seccion === 'usuarios' && esGerente && <><CabeceraSeccion icono={UserRound} titulo="Usuarios" texto="Cuentas y roles registrados en Supabase Auth." />{cuentas === null ? <p role="status">Cargando cuentas…</p> : cuentas === false ? <p role="alert">No se pudieron consultar las cuentas.</p> : <ul>{cuentas.map(c => <li key={c.id}>{c.correo} · {c.rol || 'Sin rol'}{c.bloqueada ? ' · Bloqueada' : ''}</li>)}</ul>}<p>La creación, el bloqueo y el cambio de roles se realizan desde el canal administrativo de Supabase.</p></>}
          </section>
        </div>
      </div>
    </div>
  )
}
