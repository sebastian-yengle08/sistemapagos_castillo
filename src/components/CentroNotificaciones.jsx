// Centro de notificaciones de la campana (HU-13). Son avisos internos calculados
// con los datos actuales, sin estados de lectura guardados. Los avisos al dispositivo (Web Push) son aparte:
// ver src/components/AvisosDispositivo.jsx y api/avisos-push.js.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, CheckCircle2, ChevronRight, X } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { agruparAvisos } from '../utils/avisos'
import { diasEntre, formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { iconoDeTipo } from './ReciboFila'
import { Ventana, Insignia, usePresencia } from './ui'

// Grupos que requieren atención. Cada obligación pertenece a un solo grupo (agruparAvisos).
const GRUPOS = [
  { clave: 'vencidos', titulo: 'Vencidas', tono: 'venc' },
  { clave: 'hoy', titulo: 'Vencen hoy', tono: 'pend' },
  { clave: 'tresDias', titulo: 'Próximos 3 días', tono: 'pend' },
]
const MAXIMO_POR_GRUPO = 5

function useConsulta(consulta) {
  const [coincide, setCoincide] = useState(() => typeof window !== 'undefined' && window.matchMedia(consulta).matches)
  useEffect(() => {
    const media = window.matchMedia(consulta)
    const actualizar = () => setCoincide(media.matches)
    actualizar()
    media.addEventListener('change', actualizar)
    return () => media.removeEventListener('change', actualizar)
  }, [consulta])
  return coincide
}

function plazo(dias) {
  if (dias < 0) return `Venció hace ${-dias} ${dias === -1 ? 'día' : 'días'}`
  if (dias === 0) return 'Vence hoy'
  if (dias === 1) return 'Vence mañana'
  return `Vence en ${dias} días`
}

/** Calcula los avisos que requieren atención; se recalcula cuando cambian las obligaciones. */
export function useAvisosPendientes() {
  const { recibos } = useDatos()
  const hoy = hoyISO()
  return useMemo(() => {
    const g = agruparAvisos(recibos.filter((r) => r.estado !== 'Pagado'), hoy)
    const atencion = g.vencidos.length + g.hoy.length + g.tresDias.length
    return { grupos: g, atencion, hoy }
  }, [recibos, hoy])
}

function ListaAvisos({ grupos, atencion, hoy, alNavegar, origen, fondo, tituloId }) {
  return (
    <div className="notif-body">
      <div className="notif-head">
        <div>
          <h2 id={tituloId}>Notificaciones</h2>
          <p>{atencion === 0 ? 'Sin vencimientos que requieran atención' : `${atencion} ${atencion === 1 ? 'obligación requiere' : 'obligaciones requieren'} atención`}</p>
        </div>
      </div>
      {atencion === 0 ? (
        <div className="notif-empty">
          <span aria-hidden="true"><CheckCircle2 size={22} /></span>
          <strong>Estás al día</strong>
          <p>No hay obligaciones vencidas ni por vencer en los próximos 3 días.</p>
        </div>
      ) : (
        <div className="notif-groups">
          {GRUPOS.filter(({ clave }) => grupos[clave].length > 0).map(({ clave, titulo, tono }, indiceGrupo) => {
            const lista = grupos[clave]
            return (
              <section key={clave} className={`notif-group tone-${tono}`} aria-labelledby={`${tituloId}-${clave}`} style={{ '--i': indiceGrupo }}>
                <h3 id={`${tituloId}-${clave}`}><span className="notif-dot" aria-hidden="true" />{titulo}<span className="notif-count">{lista.length}</span></h3>
                <ul>
                  {lista.slice(0, MAXIMO_POR_GRUPO).map((r) => {
                    const Icono = iconoDeTipo(r.tipo)
                    return (
                      <li key={r.id}>
                        <Link to={`/recibos/${r.id}`} state={{ origen, fondo }} className="notif-item" onClick={alNavegar}>
                          <span className="notif-icon" aria-hidden="true"><Icono size={17} /></span>
                          <span className="notif-text">
                            <strong>{r.empresa}</strong>
                            <small>{plazo(diasEntre(hoy, r.fechaLimite))}</small>
                          </span>
                          <span className="notif-amount">
                            <b className="amount">{formatoSoles(r.monto)}</b>
                            <Insignia estado={clave === 'vencidos' ? 'Vencido' : 'Vence pronto'} tamano="sm" />
                          </span>
                          <ChevronRight size={16} className="notif-arrow" aria-hidden="true" />
                        </Link>
                      </li>
                    )
                  })}
                </ul>
                {lista.length > MAXIMO_POR_GRUPO && <Link to="/avisos" className="notif-more" onClick={alNavegar}>Ver {lista.length - MAXIMO_POR_GRUPO} más</Link>}
              </section>
            )
          })}
        </div>
      )}
      <div className="notif-foot">
        <p>Avisos dentro de la aplicación. Los avisos al dispositivo se activan en Configuración › Notificaciones.</p>
        <Link to="/avisos" className="notif-all" onClick={alNavegar}>Ver todas <ChevronRight size={16} aria-hidden="true" /></Link>
      </div>
    </div>
  )
}

/** Campana del encabezado con panel desplegable (escritorio) u hoja inferior (móvil y tableta). */
export default function CentroNotificaciones() {
  const { grupos, atencion, hoy } = useAvisosPendientes()
  const [abierto, setAbierto] = useState(false)
  const escritorio = useConsulta('(min-width: 901px)')
  const fondo = useLocation()
  const { pathname } = fondo
  const ancla = useRef(null)
  const boton = useRef(null)
  const panel = useRef(null)
  const tituloId = useId()
  const [montado, saliendo] = usePresencia(abierto && escritorio, 180)

  const cerrar = (devolverFoco = false) => {
    setAbierto(false)
    if (devolverFoco) boton.current?.focus()
  }

  // Al cambiar de pantalla se cierra el panel.
  useEffect(() => { setAbierto(false) }, [pathname])

  // Escritorio: cerrar con Escape o al hacer clic fuera. El panel no bloquea el resto de la interfaz.
  useEffect(() => {
    if (!abierto || !escritorio) return undefined
    const alPulsarFuera = (e) => { if (!ancla.current?.contains(e.target)) setAbierto(false) }
    const alTecla = (e) => { if (e.key === 'Escape') cerrar(true) }
    document.addEventListener('pointerdown', alPulsarFuera)
    document.addEventListener('keydown', alTecla)
    const enfoque = requestAnimationFrame(() => panel.current?.focus())
    return () => {
      cancelAnimationFrame(enfoque)
      document.removeEventListener('pointerdown', alPulsarFuera)
      document.removeEventListener('keydown', alTecla)
    }
  }, [abierto, escritorio])

  const etiqueta = atencion === 0 ? 'Notificaciones, sin vencimientos pendientes' : `Notificaciones, ${atencion} ${atencion === 1 ? 'obligación requiere' : 'obligaciones requieren'} atención`
  const lista = <ListaAvisos grupos={grupos} atencion={atencion} hoy={hoy} alNavegar={() => setAbierto(false)} origen={pathname} fondo={fondo} tituloId={tituloId} />

  return (
    <div className="notif-anchor" ref={ancla}>
      <button
        ref={boton}
        type="button"
        className={`icon-button notif-bell ${abierto ? 'is-open' : ''}`}
        aria-label={etiqueta}
        aria-haspopup="dialog"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
      >
        <Bell size={19} aria-hidden="true" />
        {atencion > 0 && <span className="notif-badge" key={atencion} aria-hidden="true">{atencion > 9 ? '9+' : atencion}</span>}
      </button>

      {escritorio && montado && (
        <div ref={panel} tabIndex={-1} role="dialog" aria-labelledby={tituloId} className={`notif-popover ${saliendo ? 'is-leaving' : ''}`}>
          <button type="button" className="notif-close" onClick={() => cerrar(true)} aria-label="Cerrar notificaciones"><X size={18} /></button>
          {lista}
        </div>
      )}

      {!escritorio && (
        <Ventana abierta={abierto} onCerrar={() => setAbierto(false)} titulo="Notificaciones" alto="max-h-[70dvh]" className="notif-sheet">
          {lista}
        </Ventana>
      )}
    </div>
  )
}
