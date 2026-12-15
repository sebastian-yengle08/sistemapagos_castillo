// Configuración → Medios de pago → Gestionar autorizaciones (solo gerente).
// Autorizar = reservar fondos en la tarjeta. El pago se completa cuando el asistente captura la reserva.
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ChevronLeft, CreditCard, Info, Lock, RefreshCw, ShieldCheck, Truck, XCircle } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { refrescarDatos } from '../data/datosReales'
import { Boton, EncabezadoPagina, Vacio, Ventana, claseInput } from '../components/ui'
import { formatoFecha } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { construirTarjeta, descripcionFase, mensajeError, normalizarTransaccion, transaccionDirecta, accionesPermitidas } from '../pagoDirecto/fases'
import { buscarObligaciones, ejecutarOperacion, obligacionesElegibles, reservaSinCobro } from '../pagoDirecto/operar'
import { configDirecto, pagoDirecto, useEstadoDirecto } from '../pagoDirecto/cliente'
import { EstadoOperacion } from '../pagoDirecto/componentes'

const BrickTarjeta = lazy(() => import('../pagoDirecto/BrickTarjeta'))

export default function AutorizacionesPage() {
  const { recibos, proveedores = [] } = useDatos()
  const estadoServidor = useEstadoDirecto()
  const [vigentes, setVigentes] = useState(null) // reservas autorizadas vigentes según GET /api/pago-directo
  const [errorLista, setErrorLista] = useState('')
  const [seleccion, setSeleccion] = useState(null) // recibo que se va a autorizar
  const [brick, setBrick] = useState('cargando') // cargando | listo | error
  const [enviando, setEnviando] = useState(false)
  const [porCancelar, setPorCancelar] = useState(null)
  const [ocupado, setOcupado] = useState(null) // id de la transacción con una acción en curso
  const [resultados, setResultados] = useState([]) // resultados definitivos o recuperados de esta sesión
  const [aviso, setAviso] = useState(null)
  const [deshabilitado, setDeshabilitado] = useState(false)
  const [reservasInciertas, setReservasInciertas] = useState([])
  const [busqueda, setBusqueda] = useState('')
  const bloqueo = useRef(false)
  const avisoRef = useRef(null)
  const enfocarAviso = useRef(false)

  useEffect(() => {
    if (seleccion || !aviso || !enfocarAviso.current) return undefined
    enfocarAviso.current = false
    const cuadro = requestAnimationFrame(() => avisoRef.current?.focus())
    return () => cancelAnimationFrame(cuadro)
  }, [seleccion, aviso])

  const nombreProveedor = (id, respaldo) => proveedores.find((p) => p.id === id)?.nombre ?? respaldo
  const elegibles = obligacionesElegibles(recibos, configDirecto.proveedorId).filter((r) => !(vigentes ?? []).some((t) => t.reciboId === r.id))
  const encontradas = buscarObligaciones(elegibles, busqueda, nombreProveedor)
  const conDirecta = recibos.map((r) => ({ r, t: transaccionDirecta(r) })).filter((x) => x.t)
  const reciboDe = (id) => recibos.find((r) => r.id === id)

  const cargarVigentes = useCallback(async () => {
    setErrorLista('')
    const r = await pagoDirecto.listar()
    if (r.ok) setVigentes(r.datos.map((t) => normalizarTransaccion(t)))
    else { setVigentes([]); setErrorLista(mensajeError(r.codigo)) }
  }, [])
  useEffect(() => { if (configDirecto.ok) cargarVigentes() }, [cargarVigentes])
  // Si el SDK no logra crear el Brick (clave inválida, red), no siempre llama a onError: se avisa tras un plazo.
  useEffect(() => {
    if (!seleccion || brick !== 'cargando') return undefined
    const plazo = window.setTimeout(() => setBrick((b) => (b === 'cargando' ? 'error' : b)), 15000)
    return () => window.clearTimeout(plazo)
  }, [seleccion, brick])

  async function actualizarTodo() {
    await Promise.all([refrescarDatos({ silencioso: true }), cargarVigentes()])
  }
  function anotar(transaccion, texto, tono) {
    if (transaccion) setResultados((lista) => [{ ...transaccion, texto, tono, clave: `${transaccion.id}:${Date.now()}` }, ...lista.filter((x) => x.id !== transaccion.id)].slice(0, 5))
    setAviso({ texto, tono })
  }

  // onSubmit del Brick: el token solo existe dentro de esta función y de la solicitud.
  async function reservar(datosBrick) {
    if (bloqueo.current || !seleccion) throw new Error('en_curso')
    if (!elegibles.some((r) => r.id === seleccion.id)) {
      setSeleccion(null)
      setAviso({ texto: mensajeError('obligacion_no_disponible'), tono: 'error' })
      throw new Error('obligacion_no_disponible')
    }
    const tarjeta = construirTarjeta(datosBrick)
    if (!tarjeta) { setAviso({ texto: mensajeError('tarjeta_invalida'), tono: 'error' }); throw new Error('tarjeta_invalida') }
    bloqueo.current = true; setEnviando(true); setAviso(null)
    const recibo = seleccion
    try {
      const r = await ejecutarOperacion(pagoDirecto, { accion: 'reservar', reciboId: recibo.id, tarjeta })
      if (r.tipo === 'incierto') setReservasInciertas((ids) => ids.includes(recibo.id) ? ids : [...ids, recibo.id])
      if (r.codigo === 'pagos_directos_deshabilitados') setDeshabilitado(true)
      if (r.tipo === 'resultado') anotar(r.transaccion, descripcionFase(r.transaccion.fase).texto, r.transaccion.fase === 'autorizada' ? 'ok' : r.transaccion.fase === 'rechazada' ? 'error' : 'info')
      else if (r.tipo === 'incierto') anotar(r.transaccion, `${mensajeError(r.codigo)}${r.transaccion ? ` Último estado registrado: ${descripcionFase(r.transaccion.fase).etiqueta}.` : ' No se encontró un estado registrado; concilia antes de intentarlo otra vez.'}`, 'error')
      else anotar(null, mensajeError(r.codigo), 'error')
    } finally {
      // Se cierra el formulario en cualquier caso: un token ya usado no se reenvía.
      enfocarAviso.current = true
      setSeleccion(null); setEnviando(false); bloqueo.current = false
      await actualizarTodo()
    }
  }

  async function operar(accion, transaccion) {
    if (bloqueo.current) return
    bloqueo.current = true; setOcupado(transaccion.id); setAviso(null)
    try {
      const r = await ejecutarOperacion(pagoDirecto, { accion, transaccionId: transaccion.id })
      if (r.tipo === 'resultado' && reservaSinCobro(r.transaccion.fase)) setReservasInciertas((ids) => ids.filter((id) => id !== transaccion.reciboId))
      if (r.codigo === 'pagos_directos_deshabilitados') setDeshabilitado(true)
      if (r.tipo === 'resultado') anotar(r.transaccion, descripcionFase(r.transaccion.fase).texto, r.transaccion.fase === 'cancelada' ? 'ok' : 'info')
      else anotar(r.transaccion, mensajeError(r.codigo), 'error')
    } finally {
      setPorCancelar(null); setOcupado(null); bloqueo.current = false
      await actualizarTodo()
    }
  }

  // Autorizaciones vigentes según la API + operaciones abiertas leídas bajo RLS (en curso, inciertas o vencidas).
  const porId = new Map()
  for (const { t } of conDirecta) porId.set(t.id, t)
  for (const t of vigentes ?? []) {
    const abierta = porId.get(t.id)
    // Lecturas concurrentes pueden discrepar; no ofrecer cancelar una reserva cuyo estado es incierto.
    porId.set(t.id, abierta && abierta.fase !== t.fase ? { ...t, ...abierta, fase: 'incierta' } : { ...abierta, ...t })
  }
  const operaciones = [...porId.values()].sort((a, b) => (a.venceEn ?? '') < (b.venceEn ?? '') ? -1 : 1)

  return (
    <div className="operations-page direct-page">
      <Link to="/configuracion" className="back-link"><ChevronLeft size={18} aria-hidden="true" /> Configuración</Link>
      <EncabezadoPagina titulo="Gestionar autorizaciones" texto={!estadoServidor ? 'Verificando configuración del servidor.' : estadoServidor.entorno === 'produccion' ? 'Entorno productivo.' : 'Entorno de prueba Sandbox: no hay cobro real.'}>
        {configDirecto.ok && <Boton variante="secundario" onClick={actualizarTodo}><RefreshCw size={16} aria-hidden="true" /> Actualizar</Boton>}
      </EncabezadoPagina>
      {configDirecto.ok && <p className="settings-callout"><Info size={16} aria-hidden="true" /> Autorizar no paga la obligación. La obligación sigue pendiente hasta que se confirme la captura.</p>}
      {configDirecto.ok && !estadoServidor?.reservas_habilitadas && <p className="direct-hint" role="status">Nuevas reservas deshabilitadas o configuración pendiente de verificar. Las operaciones abiertas se conservan para consulta y resolución.</p>}
      {aviso && !seleccion && <p ref={avisoRef} tabIndex={-1} role={aviso.tono === 'error' ? 'alert' : 'status'} className={`direct-message is-${aviso.tono}`}>{aviso.texto}</p>}

      {!configDirecto.ok ? (
        <Vacio icono={Lock} titulo="Pago directo no disponible" texto="La configuración del entorno no está disponible o no es válida." />
      ) : <div className="direct-grid">
        <section className="panel direct-panel" aria-labelledby="dir-elegibles">
          <h2 id="dir-elegibles">Obligaciones elegibles</h2>
          <p className="direct-hint">Obligaciones de categoría Proveedor pendientes del proveedor habilitado, en soles y sin préstamo.</p>
          <label className="direct-search">Buscar por proveedor, concepto o código<input className={claseInput()} type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar obligación" /></label>
          {encontradas.length ? <ul className="direct-list">{encontradas.map((r) => (
            <li key={r.id} className="direct-item">
              <span className="direct-item-icon" aria-hidden="true"><Truck size={18} /></span>
              <div className="direct-item-text">
                <strong>{nombreProveedor(r.proveedorId, r.empresa)}</strong>
                <small>{r.codigo}{r.concepto ? ` · ${r.concepto}` : ''} · Vence {formatoFecha(r.fechaLimite)}</small>
              </div>
              <strong className="direct-amount">{formatoSoles(r.monto)}</strong>
              {!deshabilitado && <Boton variante="primario" className="btn-compact" disabled={!estadoServidor?.reservas_habilitadas || enviando || Boolean(ocupado) || reservasInciertas.includes(r.id)} onClick={() => { setAviso(null); setBrick('cargando'); setSeleccion(r) }}>Autorizar</Boton>}
              {reservasInciertas.includes(r.id) && <p className="direct-hint">Resultado pendiente de verificación. Actualiza los datos y concilia la operación cuando aparezca.</p>}
            </li>
          ))}</ul> : <Vacio compacto icono={ShieldCheck} titulo={busqueda ? 'Sin resultados' : 'Sin obligaciones elegibles'} texto={busqueda ? 'Prueba otra búsqueda.' : 'No hay obligaciones pendientes del proveedor habilitado sin una operación en curso.'} />}
        </section>

        <section className="panel direct-panel" aria-labelledby="dir-vigentes">
          <h2 id="dir-vigentes">Autorizaciones y operaciones en curso</h2>
          {errorLista && <p role="alert" className="direct-message is-error">{errorLista}</p>}
          {vigentes === null ? <p role="status" className="direct-hint">Consultando autorizaciones…</p> : operaciones.length ? <ul className="direct-list">{operaciones.map((t) => {
            const r = reciboDe(t.reciboId)
            const acciones = accionesPermitidas(t.fase, 'gerente', r?.tipo)
            return (
              <li key={t.id} className="direct-item is-stacked">
                <div className="direct-item-text">
                  <strong>{r ? nombreProveedor(r.proveedorId, r.empresa) : 'Obligación'}</strong>
                  <small>{r ? `${r.concepto || r.codigo} · Vence ${formatoFecha(r.fechaLimite)}` : t.reciboId}</small>
                </div>
                <EstadoOperacion transaccion={t} compacto />
                <div className="detail-action-row">
                  {acciones.cancelar && <Boton variante="destructive" className="btn-compact" disabled={Boolean(ocupado)} onClick={() => setPorCancelar(t)}><XCircle size={16} aria-hidden="true" /> Cancelar reserva</Boton>}
                  {acciones.conciliar && <Boton className="btn-compact" disabled={Boolean(ocupado)} onClick={() => operar('conciliar', t)}><RefreshCw size={16} aria-hidden="true" /> {ocupado === t.id ? 'Conciliando…' : 'Conciliar'}</Boton>}
                </div>
              </li>
            )
          })}</ul> : <Vacio compacto icono={CreditCard} titulo="Sin autorizaciones vigentes" texto="Las reservas que autorices aparecerán aquí hasta que se capturen, cancelen o venzan." />}
        </section>

        {resultados.length > 0 && <section className="panel direct-panel" aria-labelledby="dir-resultados">
          <h2 id="dir-resultados">Resultados recientes</h2>
          <ul className="direct-list">{resultados.map((t) => {
            const r = reciboDe(t.reciboId)
            return <li key={t.clave} className="direct-item is-stacked"><div className="direct-item-text"><strong>{r ? nombreProveedor(r.proveedorId, r.empresa) : t.reciboId}</strong><small>{descripcionFase(t.fase).texto}</small></div><EstadoOperacion transaccion={t} compacto /></li>
          })}</ul>
        </section>}
      </div>}

      <Ventana abierta={Boolean(seleccion && elegibles.some((r) => r.id === seleccion.id))} onCerrar={() => !enviando && setSeleccion(null)} titulo="Autorizar reserva" ancho="max-w-xl" className="direct-authorize-window">
        {seleccion && elegibles.some((r) => r.id === seleccion.id) && <div className="direct-authorize">
          <h2>Autorizar reserva</h2>
          <dl className="direct-facts is-summary">
            <div><dt>Proveedor</dt><dd>{nombreProveedor(seleccion.proveedorId, seleccion.empresa)}</dd></div>
            <div><dt>Concepto</dt><dd>{seleccion.concepto || seleccion.codigo}</dd></div>
            <div><dt>Vencimiento</dt><dd>{formatoFecha(seleccion.fechaLimite)}</dd></div>
            <div><dt>Importe a reservar</dt><dd><strong>{formatoSoles(seleccion.monto)}</strong></dd></div>
          </dl>
          <p className="settings-callout"><Info size={16} aria-hidden="true" /> Se reservará el importe completo en una sola cuota. No es un cobro todavía y la tarjeta no queda guardada.</p>
          {aviso?.tono === 'error' && <p role="alert" className="direct-message is-error">{aviso.texto}</p>}
          {brick === 'error' && <p role="alert" className="direct-message is-error"><AlertTriangle size={16} aria-hidden="true" /> No se pudo cargar el formulario de Mercado Pago. Revisa la configuración y la conexión; luego cierra y vuelve a intentarlo.</p>}
          {brick === 'cargando' && <p role="status" className="direct-hint">Cargando formulario seguro de Mercado Pago…</p>}
          {enviando && <p role="status" className="direct-hint">Reservando fondos… no cierres esta ventana.</p>}
          <Suspense fallback={null}>
            <BrickTarjeta key={seleccion.id} publicKey={configDirecto.publicKey} monto={seleccion.monto} onEnviar={reservar} onListo={() => setBrick('listo')} onFalla={() => setBrick('error')} />
          </Suspense>
        </div>}
      </Ventana>

      <Ventana abierta={Boolean(porCancelar)} onCerrar={() => !ocupado && setPorCancelar(null)} titulo="Cancelar reserva">
        {porCancelar && <>
          <h2 className="text-xl font-bold">¿Cancelar esta reserva?</h2>
          <p className="mt-2 text-suave">Se liberarán {formatoSoles(porCancelar.monto)} reservados{porCancelar.ultimos4 ? ` en la tarjeta •••• ${porCancelar.ultimos4}` : ''}. La obligación seguirá pendiente y el asistente ya no podrá pagarla con esta reserva.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Boton disabled={Boolean(ocupado)} onClick={() => setPorCancelar(null)}>Volver</Boton>
            <Boton variante="peligro" disabled={Boolean(ocupado)} onClick={() => operar('cancelar', porCancelar)}>{ocupado ? 'Cancelando…' : 'Sí, cancelar reserva'}</Boton>
          </div>
        </>}
      </Ventana>
    </div>
  )
}
