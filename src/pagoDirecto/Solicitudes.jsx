import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Boton, Ventana } from '../components/ui'
import { useDatos } from '../data/useDatos'
import { refrescarDatos } from '../data/datosReales'
import { formatoSoles } from '../utils/dinero'
import { construirTarjeta, mensajeError } from './fases'
import { configDirecto, pagoDirecto, useEstadoDirecto } from './cliente'

const BrickTarjeta = lazy(() => import('./BrickTarjeta'))
const etiquetas = { pendiente:'Pendiente de aprobación', procesando:'Pago en proceso', incierta:'Resultado por verificar', confirmada:'Pago confirmado', rechazada:'Solicitud rechazada', rechazada_pago:'Pago rechazado', cancelada:'Solicitud cerrada' }

export function SolicitudDetalle({ recibo, perfil, proveedor }) {
  const estadoServidor=useEstadoDirecto()
  const [solicitud,setSolicitud]=useState(null)
  const [error,setError]=useState('')
  const [ocupado,setOcupado]=useState(false)
  const [confirmar,setConfirmar]=useState(false)
  const bloqueo=useRef(false)
  const visible=perfil==='asistente' && recibo.tipo==='Proveedor' && recibo.proveedorId===configDirecto.proveedorId && !recibo.prestamoId
  const elegible=visible && recibo.estado!=='Pagado'
  const cargar=useCallback(async()=>{
    const r=await pagoDirecto.listarSolicitudes(recibo.id)
    if (r.ok) setSolicitud(r.datos[0] ?? null)
    else setError(mensajeError(r.codigo))
    await refrescarDatos({silencioso:true})
  },[recibo.id])
  useEffect(()=>{ if (configDirecto.ok && perfil==='asistente' && estadoServidor?.modalidad_inmediata) cargar() },[cargar,perfil,estadoServidor?.modalidad_inmediata])
  if (!visible || !estadoServidor?.modalidad_inmediata) return null
  const abierta=solicitud && ['pendiente','procesando','incierta'].includes(solicitud.estado)
  async function enviar() {
    if (bloqueo.current) return
    bloqueo.current=true; setOcupado(true); setError(''); setConfirmar(false)
    try {
      const r=await pagoDirecto.solicitarAutorizacion(recibo.id)
      if (!r.ok) setError(r.incierto ? 'Resultado por verificar. Actualiza el estado antes de volver a solicitar.' : mensajeError(r.codigo))
      await cargar()
    } finally { bloqueo.current=false; setOcupado(false) }
  }
  return <section className="detail-section" aria-label="Solicitud de pago">
    {solicitud && <p role="status"><strong>{etiquetas[solicitud.estado] ?? 'Estado por verificar'}</strong></p>}
    {error && <p role="alert">{error}</p>}
    {confirmar ? <div><p>Beneficiario {proveedor?.nombre ?? recibo.empresa} · Importe {formatoSoles(recibo.monto)}</p><p>La obligación seguirá pendiente mientras el gerente revisa la solicitud.</p><div className="detail-action-row"><Boton disabled={ocupado} onClick={()=>setConfirmar(false)}>Volver</Boton><Boton variante="primario" disabled={ocupado} onClick={enviar}>Solicitar autorización de pago</Boton></div></div> : elegible && !abierta && !recibo.transaccion && estadoServidor.solicitudes_habilitadas && <Boton variante="primario" disabled={ocupado} onClick={()=>setConfirmar(true)}>Pagar</Boton>}
    {solicitud && <Boton className="btn-compact" disabled={ocupado} onClick={cargar}>Actualizar estado</Boton>}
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
  useEffect(()=>{ if(configDirecto.ok && estadoServidor?.modalidad_inmediata) cargar() },[cargar,estadoServidor?.modalidad_inmediata])
  if (!estadoServidor?.modalidad_inmediata) return null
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
    {lista===null ? <p>Consultando solicitudes…</p> : !lista.length ? <p>No hay solicitudes.</p> : <ul className="direct-list">{lista.map(s=>{ const r=reciboDe(s); return <li className="direct-item is-stacked" key={s.id}>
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
