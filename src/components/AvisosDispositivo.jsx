// Avisos en ESTE dispositivo (Web Push): estado del permiso y de la suscripción, activar y desactivar.
// Se usa en Configuración › Notificaciones, para gerente y asistente. Solo muestra "activo" cuando el servidor
// confirmó la suscripción después de que el servicio push aceptó un aviso.
import { useCallback, useEffect, useRef, useState } from 'react'
import { BellRing, Smartphone } from 'lucide-react'
import { Boton } from './ui'
import { activarAvisos, consultarEstado, desactivarAvisos } from '../utils/push'
import { TEXTO_ESTADO, TEXTO_INCOMPATIBLE } from '../utils/pushEstado'

export default function AvisosDispositivo() {
  const [info, setInfo] = useState({ estado: 'cargando' })
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState(null) // { tipo: 'ok' | 'error', texto }
  const bloqueo = useRef(false)

  const actualizar = useCallback(async () => {
    try { setInfo(await consultarEstado()) } catch { setInfo({ estado: 'desconocido' }) }
  }, [])
  useEffect(() => {
    actualizar()
    // El permiso puede cambiar en la configuración del navegador mientras la página está abierta
    const alVolver = () => document.visibilityState === 'visible' && actualizar()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  }, [actualizar])

  async function ejecutar(accion, exito) {
    if (bloqueo.current) return
    bloqueo.current = true; setOcupado(true); setMensaje(null)
    try {
      await accion()
      setMensaje({ tipo: 'ok', texto: exito })
    } catch (e) {
      setMensaje({ tipo: 'error', texto: e?.message || 'No se pudo completar. Inténtalo de nuevo.' })
    } finally {
      await actualizar()
      bloqueo.current = false; setOcupado(false)
    }
  }

  const { estado, motivo } = info
  const activar = (reemplazar = false) => ejecutar(() => activarAvisos({ reemplazar }), 'Activación confirmada por el servicio de avisos.')
  const desactivar = () => ejecutar(desactivarAvisos, 'Avisos desactivados en este dispositivo.')

  const texto = estado === 'cargando' ? 'Consultando…' : estado === 'no_soportado' ? TEXTO_INCOMPATIBLE[motivo] ?? TEXTO_ESTADO.no_soportado : TEXTO_ESTADO[estado]
  let control = null
  if (estado === 'activo') control = <Boton variante="secundario" className="btn-compact" disabled={ocupado} onClick={desactivar}>Desactivar</Boton>
  else if (estado === 'otra_cuenta') control = <Boton variante="secundario" className="btn-compact" disabled={ocupado} onClick={() => activar(true)}>Usar con mi cuenta</Boton>
  else if (estado === 'inactivo' || estado === 'pendiente' || estado === 'desconocido') control = <Boton variante="primario" className="btn-compact" disabled={ocupado} onClick={() => activar(false)}>Activar</Boton>

  return (
    <>
      <div className="setting-row">
        <span className="setting-row-icon" aria-hidden="true">{estado === 'activo' ? <BellRing size={18} /> : <Smartphone size={18} />}</span>
        <div className="setting-row-text">
          <strong>Este dispositivo</strong>
          <p aria-live="polite">{ocupado ? 'Procesando…' : texto}</p>
        </div>
        {control && <div className="setting-row-control">{control}</div>}
      </div>
      {mensaje && <p role={mensaje.tipo === 'error' ? 'alert' : 'status'} className={mensaje.tipo === 'ok' ? 'settings-success' : 'settings-footnote'}>{mensaje.texto}</p>}
    </>
  )
}
