import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Banknote, CalendarClock, FileText, Pencil, Trash2, Wallet } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { Boton, Insignia, Ventana, claseBoton } from '../components/ui'
import RegistrarPagoModal from '../components/RegistrarPagoModal'
import VisorComprobante from '../components/VisorComprobante'
import { iconoDeTipo } from '../components/ReciboFila'
import { estadoVisible } from '../utils/estado'
import { diasEntre, fechaLimaDeInstante, formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { estadoBotonPago, transaccionDirecta } from '../pagoDirecto/fases'
import { PagoDirectoDetalle } from '../pagoDirecto/componentes'
import { SolicitudDetalle } from '../pagoDirecto/Solicitudes'
import { configDirecto } from '../pagoDirecto/cliente'
const PAGOS_LISTOS = true

export default function ReciboDetallePage() {
  const { id } = useParams()
  const { recibos, proveedores = [] } = useDatos()
  const { perfil } = useAuth()
  const navegar = useNavigate()
  const { state } = useLocation()
  const [pagando, setPagando] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [borrando, setBorrando] = useState(false)
  const [error, setError] = useState('')
  const [verComprobante, setVerComprobante] = useState(false)
  const [expandido, setExpandido] = useState(false)
  const origen = state?.origen ?? '/deudas'
  const volver = () => state?.fondo ? navegar(-1) : navegar(origen, { replace: true })
  const r = recibos.find(x => x.id === id)
  const hoy = hoyISO()
  const estado = r ? estadoVisible(r, hoy) : null
  const dias = r ? diasEntre(hoy, r.fechaLimite) : 0
  const Icono = iconoDeTipo(r?.tipo)
  const pagado = r?.estado === 'Pagado'
  // Cualquier transacción abierta (incluido el pago directo) bloquea el pago manual, la edición y la eliminación.
  const procesando = r?.transaccion?.estado === 'Procesando'
  const directa = r ? transaccionDirecta(r) : null
  const pagoDirectoVisible = estadoBotonPago({ recibo: r, perfil, habilitado: configDirecto.ok, proveedorId: configDirecto.proveedorId, fase: directa?.fase }).mostrar
  const cuotaPrevia = r?.prestamoId && !pagado ? recibos.filter(x => x.prestamoId === r.prestamoId && x.cuota < r.cuota && x.estado !== 'Pagado').sort((a,b) => a.cuota - b.cuota)[0]?.cuota : null
  const proveedor = r?.proveedorId ? proveedores.find(p => p.id === r.proveedorId) : null
  // Las obligaciones a un proveedor registrado se pagan solo con Pagar; el pago manual queda para el resto.
  const proveedorRegistrado = r?.tipo === 'Proveedor' && Boolean(r.proveedorId)
  const nota = dias < 0 ? `${-dias} ${dias === -1 ? 'día de atraso' : 'días de atraso'}` : dias === 0 ? 'Vence hoy' : `Faltan ${dias} ${dias === 1 ? 'día' : 'días'}`
  const enDialogo = pagando || eliminando || verComprobante
  const info = r ? [
    r.titular && ['Titular', r.titular],
    r.concepto && ['Concepto', r.concepto],
    r.tipo === 'Proveedor' && proveedor?.documento && ['RUC o documento', proveedor.documento],
    r.prestamoId && ['Número de cuota', r.cuota],
  ].filter(Boolean) : []
  return <>
    <Ventana abierta={!enDialogo} onCerrar={volver} titulo="Detalle de obligación" lateral ancho="max-w-xl" className={`obligation-detail ${expandido ? 'is-expanded' : ''}`}>
      {!r ? <div className="detail-missing"><h2>Obligación no encontrada</h2><p>Es posible que ya no esté disponible.</p><Boton onClick={volver}>Volver</Boton></div>
      : pagado ? <div className="detail-missing"><h2>Obligación pagada</h2>{r.pago?.origen === 'pasarela' ? <p>Pago con Mercado Pago registrado: {formatoSoles(r.pago.monto)}{r.pago.fecha ? ` · ${formatoFecha(r.pago.fecha)}` : ''}. Su detalle también figura en el reporte mensual PDF enviado por correo.</p> : <p>Las obligaciones pagadas no se consultan individualmente en la aplicación: su detalle figura en el reporte mensual PDF enviado por correo.</p>}<SolicitudDetalle recibo={r} perfil={perfil} proveedor={proveedor} /><Boton onClick={volver}>Volver</Boton></div> : <>
        <button type="button" className="detail-expand" aria-expanded={expandido} onClick={() => setExpandido(!expandido)}>{expandido ? 'Reducir panel' : 'Expandir panel'}</button>
        <header className="detail-heading"><span className="detail-icon"><Icono size={24} aria-hidden="true" /></span><div><p>{r.tipo} · {r.codigo}</p><h1>{r.empresa}</h1><Insignia estado={estado} tamano="sm" /></div></header>
        <section className="detail-finance" aria-label="Resumen financiero"><p>Importe pendiente</p><strong>{formatoSoles(pagado ? 0 : r.monto)}</strong><div><span><CalendarClock size={16} aria-hidden="true" /> Vence {formatoFecha(r.fechaLimite)}</span>{!pagado && <span className={estado === 'Vencido' ? 'text-venc-tx' : estado === 'Vence pronto' ? 'text-pend-tx' : ''}>{nota}</span>}</div></section>
        <section className="detail-section"><h2>Información de la obligación</h2>{info.length ? <dl>{info.map(([k,v]) => <div className="detail-data" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : <p className="detail-empty">No hay información adicional registrada.</p>}{r.prestamoId && <Link className="text-link" to={`/prestamos/${r.prestamoId}`}>Ver cronograma del préstamo →</Link>}</section>
        <section className="detail-section"><h2>Documentos asociados</h2><p className="detail-empty">No hay documentos de origen registrados.</p></section>
        <section className="detail-section"><h2>Actividad</h2><ol className="detail-timeline">{r.creadoEn && <li><strong>Obligación registrada</strong><span>{formatoFecha(fechaLimaDeInstante(r.creadoEn))}</span></li>}{r.pago?.fecha && <li><strong>Pago registrado</strong><span>{formatoFecha(r.pago.fecha)} · {formatoSoles(r.pago.monto ?? r.monto)}{r.pago.origen === 'pasarela' ? ' · Mercado Pago' : ''}</span></li>}<li><strong>Vencimiento programado</strong><span>{formatoFecha(r.fechaLimite)}</span></li></ol>{PAGOS_LISTOS && r.pago && r.pago.origen !== 'pasarela' && <Boton className="btn-compact" onClick={() => setVerComprobante(true)}><FileText size={16} aria-hidden="true" /> Ver comprobante de pago</Boton>}</section>
        <PagoDirectoDetalle key={r.id} recibo={r} perfil={perfil} proveedor={proveedor} />
        <SolicitudDetalle key={`solicitud-${r.id}`} recibo={r} perfil={perfil} proveedor={proveedor} />
        {perfil === 'asistente' && <section className="detail-actions" aria-label="Acciones de la obligación">
          {procesando && !directa && <p role="status" className="detail-empty">Hay una transacción en curso o pendiente de conciliación.</p>}
          {cuotaPrevia && <p className="detail-warning"><Banknote size={18} aria-hidden="true" /> Primero hay que pagar la cuota {cuotaPrevia} de este préstamo.</p>}
          {PAGOS_LISTOS && !pagado && !cuotaPrevia && !procesando && !proveedorRegistrado && <Boton variante={pagoDirectoVisible ? 'secundario' : 'primario'} onClick={() => setPagando(true)}><Wallet size={18} aria-hidden="true" /> Registrar pago manual</Boton>}
          {!pagado && !r.prestamoId && !procesando && <div className="detail-action-row"><Boton onClick={() => navegar(`/recibos/${r.id}/editar`, { state: { origen } })}><Pencil size={16} aria-hidden="true" /> Editar</Boton><Boton variante="destructive" onClick={() => setEliminando(true)}><Trash2 size={16} aria-hidden="true" /> Eliminar</Boton></div>}
        </section>}
      </>}
    </Ventana>
    {pagando && r && <RegistrarPagoModal recibo={r} onCerrar={() => { setPagando(false); if (r.estado === 'Pagado') volver() }} />}
    <VisorComprobante recibo={verComprobante ? r : null} onCerrar={() => setVerComprobante(false)} />
    <Ventana abierta={eliminando} onCerrar={() => !borrando && setEliminando(false)} titulo="Eliminar recibo"><h2 className="text-xl font-bold">¿Está seguro de eliminar este recibo?</h2><p className="mt-2 text-suave">Se eliminará el recibo de <b>{r?.empresa}</b>. Esta acción no se puede deshacer.</p>{error && <p role="alert">{error}</p>}<div className="mt-5 flex gap-3"><Boton onClick={() => setEliminando(false)} disabled={borrando}>Cancelar</Boton><Boton variante="peligro" disabled={borrando} onClick={async () => { setBorrando(true); try { await operaciones.eliminar(r.id, r.version); await refrescarDatos({ silencioso: true }); navegar(origen, { replace: true }) } catch { setError('No se pudo eliminar. Actualiza los datos e inténtalo de nuevo.') } finally { setBorrando(false) } }}>Sí, eliminar</Boton></div></Ventana>
  </>
}
