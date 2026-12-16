import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Boton, Ventana } from '../components/ui'
import { useDatos } from '../data/useDatos'
import { refrescarDatos } from '../data/datosReales'
import { formatoSoles } from '../utils/dinero'
import { formatoFecha } from '../utils/fechas'
import { construirTarjeta, mensajeError } from './fases'
import { configDirecto, pagoDirecto, useEstadoDirecto } from './cliente'

const BrickTarjeta = lazy(() => import('./BrickTarjeta'))
const etiquetas = { pendiente:'Pendiente de aprobación', procesando:'Pago en proceso', incierta:'Resultado por verificar', confirmada:'Pago confirmado', rechazada:'Solicitud rechazada', rechazada_pago:'Pago rechazado', cancelada:'Solicitud cerrada' }

const ESTADOS_ABIERTOS=['pendiente','procesando','incierta']
const ESTADOS_FALLIDOS=['rechazada','rechazada_pago','cancelada']
const INTERVALO_CONSULTA=10000
const DURACION_FALLA=4000

function Dato({ etiqueta, children, destacado=false }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 border-b border-borde py-2.5 ${destacado ? 'border-b-0 pt-3' : ''}`}>
      <dt className={destacado ? 'font-semibold text-tinta' : 'text-sm text-suave'}>{etiqueta}</dt>
      <dd className={`min-w-0 break-words text-right font-semibold text-tinta ${destacado ? 'text-xl text-brand' : ''}`}>{children}</dd>
    </div>
  )
}

// Antes de enviar la solicitud al gerente, el asistente revisa los datos registrados de la obligación.
function RevisarPagoProveedor({ recibo, proveedor, onVolver, onConfirmar }) {
  return (
    <Ventana abierta onCerrar={onVolver} titulo="Revisar pago">
      <h2 className="text-2xl font-bold text-tinta">Revisar pago</h2>
      <p className="mt-1 mb-4 text-suave">Revisa que los datos de la obligación sean correctos antes de confirmar.</p>
      <dl className="rounded-2xl border border-borde bg-sup px-4 py-1">
        <Dato etiqueta="Tipo de obligación">Proveedor</Dato>
        <Dato etiqueta="Proveedor">{recibo.empresa || proveedor?.nombre || '—'}</Dato>
        {proveedor?.documento && <Dato etiqueta="RUC o documento">{proveedor.documento}</Dato>}
        {recibo.titular && <Dato etiqueta="Titular">{recibo.titular}</Dato>}
        {recibo.concepto && <Dato etiqueta="Concepto">{recibo.concepto}</Dato>}
        {recibo.codigo && <Dato etiqueta="Código">{recibo.codigo}</Dato>}
        <Dato etiqueta="Fecha de vencimiento">{formatoFecha(recibo.fechaLimite)}</Dato>
        <Dato etiqueta="Monto">{formatoSoles(recibo.monto)}</Dato>
        <Dato etiqueta="Total a pagar" destacado>{formatoSoles(recibo.monto)}</Dato>
      </dl>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Boton onClick={onVolver}><ArrowLeft size={18} aria-hidden="true" /> Volver y corregir</Boton>
        <Boton variante="primario" grande onClick={onConfirmar}>Confirmar pago</Boton>
      </div>
    </Ventana>
  )
}

export function SolicitudDetalle({ recibo, perfil }) {
  const estadoServidor=useEstadoDirecto()
  const { proveedores=[] }=useDatos() ?? {}
  const [revisando,setRevisando]=useState(false)
  const [solicitud,setSolicitud]=useState(null)
  const [falla,setFalla]=useState(false)
  const [ocupado,setOcupado]=useState(false)
  const bloqueo=useRef(false)
  const visible=perfil==='asistente' && recibo.tipo==='Proveedor' && recibo.proveedorId===configDirecto.proveedorId && !recibo.prestamoId
  const cargar=useCallback(async()=>{
    const r=await pagoDirecto.listarSolicitudes(recibo.id)
    if (r.ok) setSolicitud(r.datos[0] ?? null)
    await refrescarDatos({silencioso:true})
  },[recibo.id])
  const activo=configDirecto.ok && perfil==='asistente' && Boolean(estadoServidor?.modalidad_inmediata)
  useEffect(()=>{ if (activo) cargar() },[cargar,activo])
  const abierta=Boolean(solicitud && ESTADOS_ABIERTOS.includes(solicitud.estado))
  // Mientras la solicitud está abierta se consulta su estado para reflejar el resultado sin recargar.
  useEffect(()=>{
    if (!activo || !abierta) return undefined
    const id=setInterval(cargar,INTERVALO_CONSULTA)
    return ()=>clearInterval(id)
  },[activo,abierta,cargar])
  const exito=solicitud?.estado==='confirmada'
  const fallida=!ocupado && !abierta && !exito && (falla || ESTADOS_FALLIDOS.includes(solicitud?.estado))
  const claveFalla=fallida ? (falla ? 'local' : solicitud?.id) : null
  // La falla se muestra unos segundos; luego el botón vuelve a "Pagar" para un nuevo intento.
  const [fallaVista,setFallaVista]=useState(null)
  useEffect(()=>{
    if (!claveFalla || fallaVista===claveFalla) return undefined
    const id=setTimeout(()=>setFallaVista(claveFalla),DURACION_FALLA)
    return ()=>clearTimeout(id)
  },[claveFalla,fallaVista])
  if (!visible || !estadoServidor?.modalidad_inmediata) return null
  async function enviar() {
    if (bloqueo.current) return
    setRevisando(false)
    bloqueo.current=true; setOcupado(true); setFalla(false)
    try {
      const r=await pagoDirecto.solicitarAutorizacion(recibo.id)
      if (!r.ok && !r.incierto) setFalla(true)
      await cargar()
    } catch { setFalla(true) }
    finally { bloqueo.current=false; setOcupado(false) }
  }
  const disponible=recibo.estado!=='Pagado' && !recibo.transaccion && estadoServidor.solicitudes_habilitadas
  let boton=null
  if (exito) boton=<Boton variante="primario" className="btn-exito" aria-disabled="true" tabIndex={-1}>Pago realizado con éxito</Boton>
  else if (ocupado || abierta) boton=<Boton variante="primario" disabled aria-busy="true">Procesando pago</Boton>
  else if (fallida && fallaVista!==claveFalla) boton=<Boton variante="destructive" disabled>Ocurrió una falla al realizar el pago</Boton>
  else if (disponible) boton=<Boton variante="primario" onClick={()=>setRevisando(true)}>Pagar</Boton>
  if (!boton) return null
  const proveedor=proveedores.find(p=>p.id===recibo.proveedorId)
  return <section className="detail-section" aria-label="Pago" aria-live="polite">{boton}
    {revisando && disponible && !ocupado && !abierta && <RevisarPagoProveedor recibo={recibo} proveedor={proveedor} onVolver={()=>setRevisando(false)} onConfirmar={enviar} />}
  </section>
}

export function SolicitudesGerente() {
  const { recibos, proveedores=[] }=useDatos()
  const estadoServidor=useEstadoDirecto()
  const [lista,setLista]=useState(null)
  const [seleccion,setSeleccion]=useState(null)
  const [consentimiento,setConsentimiento]=useState(false)
  const [ocupado,setOcupado]=useState(false)
  const [mensaje,setMensaje]=useState('')
  const [brick,setBrick]=useState('cargando')
  const bloqueo=useRef(false)
  const cargar=useCallback(async()=>{ const r=await pagoDirecto.listarSolicitudes(); if(r.ok) setLista(r.datos); else setMensaje(mensajeError(r.codigo)) },[])
  const activo=configDirecto.ok && Boolean(estadoServidor?.modalidad_inmediata)
  useEffect(()=>{
    if(!activo) return undefined
    cargar()
    // Consulta periódica: el panel aparece en cuanto un asistente pulsa Pagar.
    const id=setInterval(cargar,INTERVALO_CONSULTA)
    return ()=>clearInterval(id)
  },[cargar,activo])
  if (!activo) return null
  const abiertas=(lista ?? []).filter(s=>ESTADOS_ABIERTOS.includes(s.estado))
  // Sin solicitudes abiertas no se muestra nada (salvo el resultado de la operación recién hecha).
  if (!abiertas.length && !seleccion && !mensaje) return null
  const reciboDe=(s)=>recibos.find(r=>r.id===s.recibo_id)
  const nombre=(r)=>proveedores.find(p=>p.id===r?.proveedorId)?.nombre ?? r?.empresa ?? 'Proveedor'
  async function rechazar(s) {
    if(bloqueo.current) return
    bloqueo.current=true; setOcupado(true); setMensaje('')
    try { const r=await pagoDirecto.rechazarSolicitud(s.id); if(!r.ok) setMensaje(mensajeError(r.codigo)); await cargar() }
    finally { bloqueo.current=false; setOcupado(false) }
  }
  async function pagar(datos) {
    if(bloqueo.current || !seleccion || !consentimiento) throw new Error('consentimiento_requerido')
    const tarjeta=construirTarjeta(datos)
    if(!tarjeta) { setMensaje(mensajeError('tarjeta_invalida')); throw new Error('tarjeta_invalida') }
    bloqueo.current=true; setOcupado(true); setMensaje('')
    try {
      const r=await pagoDirecto.pagarSolicitud(seleccion.id,tarjeta)
      if(!r.ok) setMensaje(r.incierto ? 'Resultado por verificar. Consulta el estado antes de intentar otra operación.' : mensajeError(r.codigo))
      else setMensaje(r.datos.fase==='confirmada' ? 'Pago confirmado.' : r.datos.fase==='rechazada' ? 'Pago rechazado.' : 'Resultado por verificar.')
    } finally { setSeleccion(null); setConsentimiento(false); bloqueo.current=false; setOcupado(false); await Promise.all([cargar(),refrescarDatos({silencioso:true})]) }
  }
  async function conciliar(s) {
    if(bloqueo.current || !s.transaccion_id) return
    bloqueo.current=true; setOcupado(true)
    try { const r=await pagoDirecto.conciliar(s.transaccion_id); setMensaje(r.ok ? 'Estado actualizado.' : mensajeError(r.codigo)); await Promise.all([cargar(),refrescarDatos({silencioso:true})]) }
    finally { bloqueo.current=false; setOcupado(false) }
  }
  return <section className="panel direct-panel" aria-labelledby="solicitudes-titulo">
    <h2 id="solicitudes-titulo">Solicitudes pendientes</h2>
    {mensaje && <p role="status" className="direct-message">{mensaje}</p>}
    <Boton className="btn-compact" disabled={ocupado} onClick={cargar}>Actualizar</Boton>
    {abiertas.length>0 && <ul className="direct-list">{abiertas.map(s=>{ const r=reciboDe(s); return <li className="direct-item is-stacked" key={s.id}>
      <div className="direct-item-text"><strong>{nombre(r)}</strong><small>{r?.concepto || r?.codigo || s.recibo_id}</small><strong>{formatoSoles(s.monto)}</strong><p>{etiquetas[s.estado] ?? 'Estado por verificar'}</p></div>
      <div className="detail-action-row">{s.estado==='pendiente' && r && <><Boton variante="primario" disabled={ocupado || !estadoServidor.solicitudes_habilitadas} onClick={()=>{setSeleccion(s);setConsentimiento(false);setBrick('cargando');setMensaje('')}}>Aprobar y pagar</Boton><Boton variante="destructive" disabled={ocupado} onClick={()=>rechazar(s)}>Rechazar solicitud</Boton></>}{['incierta','procesando'].includes(s.estado) && s.transaccion_id && <Boton disabled={ocupado} onClick={()=>conciliar(s)}>Conciliar</Boton>}</div>
    </li> })}</ul>}
    <Ventana abierta={Boolean(seleccion)} onCerrar={()=>!ocupado && setSeleccion(null)} titulo="Aprobar y pagar" ancho="max-w-xl">
      {seleccion && <div className="direct-authorize"><h2>Aprobar y pagar</h2><p>Beneficiario {nombre(reciboDe(seleccion))}</p><p>Concepto {reciboDe(seleccion)?.concepto || reciboDe(seleccion)?.codigo}</p><p>Importe <strong>{formatoSoles(seleccion.monto)}</strong></p><p>Esta acción genera un cobro inmediato.</p>
        <label><input type="checkbox" checked={consentimiento} onChange={e=>setConsentimiento(e.target.checked)} disabled={ocupado} /> Confirmo que autorizo el cobro inmediato de este importe.</label>
        {consentimiento && <>{brick==='cargando' && <p role="status">Cargando formulario seguro…</p>}{brick==='error' && <p role="alert">No se pudo cargar el formulario seguro.</p>}<Suspense fallback={null}><BrickTarjeta publicKey={configDirecto.publicKey} monto={seleccion.monto} textoBoton="Pagar ahora" onEnviar={pagar} onListo={()=>setBrick('listo')} onFalla={()=>setBrick('error')} /></Suspense></>}
      </div>}
    </Ventana>
  </section>
}
