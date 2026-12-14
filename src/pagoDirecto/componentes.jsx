import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CreditCard, Loader2, RefreshCw, ShieldCheck } from 'lucide-react'
import { Boton, Insignia } from '../components/ui'
import { formatoSoles } from '../utils/dinero'
import { refrescarDatos } from '../data/datosReales'
import { accionesPermitidas, descripcionFase, estadoBotonPago, faseEfectiva, mensajeError, normalizarTransaccion, transaccionDirecta, FASES_DEFINITIVAS } from './fases'
import { ejecutarOperacion } from './operar'
import { configDirecto, pagoDirecto, useEstadoDirecto } from './cliente'

const formatoInstante = (iso) => iso ? new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date(iso)) : '—'
export { formatoInstante }

/** Insignia y explicación de la fase de una operación directa. */
export function EstadoOperacion({ transaccion, compacto = false }) {
  const d = descripcionFase(transaccion.fase)
  return (
    <div className={`direct-status ${compacto ? 'is-compact' : ''}`} data-tono={d.tono}>
      <div className="direct-status-head">
        <Insignia estado={d.etiqueta} tono={d.tono} tamano="sm" />
        {d.ocupado && <Loader2 size={16} className="direct-spin" aria-hidden="true" />}
      </div>
      {!compacto && <p>{d.texto}</p>}
      <dl className="direct-facts">
        <div><dt>Importe</dt><dd>{formatoSoles(transaccion.monto)}</dd></div>
        {transaccion.ultimos4 && <div><dt>Tarjeta</dt><dd>•••• {transaccion.ultimos4}</dd></div>}
        {transaccion.venceEn && !FASES_DEFINITIVAS.includes(transaccion.fase) && <div><dt>Límite interno de captura</dt><dd>{formatoInstante(transaccion.venceEn)}</dd></div>}
        {transaccion.verificadaEn && <div><dt>Verificado</dt><dd>{formatoInstante(transaccion.verificadaEn)}</dd></div>}
      </dl>
    </div>
  )
}

/**
 * Sección del detalle de una obligación con pago directo.
 * Asistente: captura la reserva existente (sin datos de tarjeta) o concilia.
 * Gerente: consulta el estado; reserva y cancela desde Configuración → Medios de pago.
 */
export function PagoDirectoDetalle({ recibo, perfil, proveedor }) {
  const estadoServidor = useEstadoDirecto()
  const abierta = transaccionDirecta(recibo)
  const [resultado, setResultado] = useState(null)
  const [mensaje, setMensaje] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [deshabilitado, setDeshabilitado] = useState(false)
  const [capturaIncierta, setCapturaIncierta] = useState(null)
  const [, refrescarReloj] = useState(0)
  const bloqueo = useRef(false)
  // Un estado abierto más restrictivo no debe quedar oculto por una lectura local autorizada anterior.
  const resultadoActual = resultado?.reciboId === recibo.id && (!abierta || abierta.id === resultado.id) ? resultado : null
  const registrada = abierta && resultadoActual?.fase === 'autorizada' && abierta.fase !== 'autorizada' ? abierta : resultadoActual ?? abierta
  useEffect(() => {
    if (registrada?.fase !== 'autorizada' || !registrada.venceEn) return undefined
    const demora = Date.parse(registrada.venceEn) - Date.now()
    if (!Number.isFinite(demora) || demora <= 0) return undefined
    const timer = window.setTimeout(() => refrescarReloj((n) => n + 1), Math.min(demora + 1, 2147483647))
    return () => window.clearTimeout(timer)
  }, [registrada?.fase, registrada?.venceEn])
  const t = registrada ? { ...registrada, fase: capturaIncierta === registrada.id ? 'incierta' : faseEfectiva(registrada) } : null
  const boton = estadoBotonPago({ recibo, perfil, habilitado: configDirecto.ok && Boolean(estadoServidor?.capturas_habilitadas) && !deshabilitado, proveedorId: configDirecto.proveedorId, fase: t?.fase, ocupado })
  if (!t && !boton.mostrar) return null
  const acciones = accionesPermitidas(t?.fase, perfil, recibo.tipo)
  const destinatario = proveedor?.nombre ?? recibo.empresa

  async function operar(accion) {
    if (bloqueo.current || (accion === 'capturar' && !accionesPermitidas(faseEfectiva(t), perfil, recibo.tipo).capturar)) { refrescarReloj((n) => n + 1); return }
    bloqueo.current = true; setOcupado(true); setMensaje(null); setConfirmando(false)
    try {
      const r = await ejecutarOperacion(pagoDirecto, { accion, transaccionId: t.id })
      if (accion === 'capturar' && r.tipo === 'incierto') setCapturaIncierta(t.id)
      if (accion === 'conciliar' && r.tipo === 'resultado') setCapturaIncierta(null)
      if (r.codigo === 'pagos_directos_deshabilitados') setDeshabilitado(true)
      if (r.transaccion) setResultado(r.transaccion)
      if (r.tipo === 'resultado') setMensaje({ tono: r.transaccion.fase === 'confirmada' ? 'ok' : 'info', texto: descripcionFase(r.transaccion.fase).texto })
      else setMensaje({ tono: 'error', texto: mensajeError(r.codigo) + (r.transaccion ? ` Estado registrado: ${descripcionFase(r.transaccion.fase).etiqueta}.` : '') })
    } finally {
      await refrescarDatos({ silencioso: true })
      bloqueo.current = false; setOcupado(false)
    }
  }
  async function actualizar() {
    if (bloqueo.current) return
    bloqueo.current = true; setOcupado(true); setMensaje(null)
    try {
      const r = await pagoDirecto.consultar(t.id)
      if (r.ok) setResultado(normalizarTransaccion(r.datos))
      else setMensaje({ tono: 'error', texto: mensajeError(r.codigo) })
    } finally {
      await refrescarDatos({ silencioso: true })
      bloqueo.current = false; setOcupado(false)
    }
  }

  return (
    <section className="detail-section direct-section" aria-label="Pago directo con Mercado Pago" aria-busy={ocupado}>
      <h2><ShieldCheck size={18} aria-hidden="true" /> Pago directo</h2>
      {configDirecto.ok && <p className="direct-hint">{!estadoServidor ? 'Configuración del servidor pendiente de verificar.' : estadoServidor.entorno === 'produccion' ? 'Entorno productivo.' : 'Entorno de prueba Sandbox: no hay cobro real.'}</p>}
      {t && <EstadoOperacion transaccion={t} />}
      {recibo.tipo !== 'Proveedor' && <p className="direct-hint">Esta operación anterior se conserva para seguimiento. Esta categoría no admite nuevos cobros directos.</p>}
      {mensaje && <p role={mensaje.tono === 'error' ? 'alert' : 'status'} className={`direct-message is-${mensaje.tono}`}>{mensaje.texto}</p>}
      {boton.mostrar && (!confirmando || !boton.habilitado) && (
        <><Boton variante="primario" disabled={!boton.habilitado} onClick={() => setConfirmando(true)}><CreditCard size={18} aria-hidden="true" /> Pagar</Boton>{boton.motivo && <p className="direct-hint">{boton.motivo}</p>}</>
      )}
      {boton.habilitado && confirmando && (
        <div className="direct-confirm" role="group" aria-label="Confirmar pago">
          <p>Se cobrará <strong>{formatoSoles(t.monto)}</strong> a favor de <strong>{destinatario}</strong> usando los fondos ya reservados{t.ultimos4 ? ` en la tarjeta •••• ${t.ultimos4}` : ''}. No se pedirán datos de tarjeta.</p>
          <div className="detail-action-row">
            <Boton disabled={ocupado} onClick={() => setConfirmando(false)}>Volver</Boton>
            <Boton variante="primario" disabled={ocupado} onClick={() => operar('capturar')}>{ocupado ? 'Procesando…' : `Confirmar pago de ${formatoSoles(t.monto)}`}</Boton>
          </div>
        </div>
      )}
      <div className="detail-action-row">
        {acciones.conciliar && <Boton disabled={ocupado} onClick={() => operar('conciliar')}><RefreshCw size={16} aria-hidden="true" /> Conciliar con Mercado Pago</Boton>}
        {abierta && <Boton variante="fantasma" className="btn-compact" disabled={ocupado} onClick={actualizar}>Actualizar estado</Boton>}
      </div>
      {configDirecto.ok && perfil === 'gerente' && abierta && <Link className="text-link" to="/metodos/autorizaciones">Gestionar autorizaciones →</Link>}
    </section>
  )
}
