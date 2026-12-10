import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Download, FileText, Mail, RotateCcw } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { operaciones } from '../data/datosReales'
import { resumenDashboard, sumarMontos } from '../data/dashboard'
import { datosPeriodo, escalaGrafico } from '../utils/analitica'
import { generarReportePdf } from '../utils/reportePdf'
import { estadoVisible } from '../utils/estado'
import { fechaLimaDeInstante, formatoFecha, horaLima, hoyISO } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import { Boton, EncabezadoPagina, Indicador, Insignia, Ventana, claseBoton } from '../components/ui'
import { iconoDeTipo } from '../components/ReciboFila'
import SelectorMes from '../components/SelectorMes'
import VisorComprobante from '../components/VisorComprobante'
import { Fila, tituloMes } from './Sprint2Common'

const CATEGORIAS = ['Servicio', 'Proveedor', 'Impuesto', 'Préstamo']
const COLORES = ['var(--category-service)', 'var(--category-provider)', 'var(--category-tax)', 'var(--category-loan)']

export function EstadisticasPage() {
  const { recibos } = useDatos()
  const hoy = hoyISO()
  const { meses } = resumenDashboard(recibos, hoy)
  const [mes, setMes] = useState(meses[11].mes)
  const [mostrarTodas, setMostrarTodas] = useState(false)
  const [categoriaActiva, setCategoriaActiva] = useState(null)
  const seleccionar = valor => { setMes(valor); setMostrarTodas(false); setCategoriaActiva(null) }
  const datos = datosPeriodo(recibos, mes)
  const liquidado = datos.totalPagado
  const vencido = sumarMontos(datos.pendientes.filter(r => r.fechaLimite < hoy))
  const escala = escalaGrafico(meses.map(item => item.total))
  const categorias = CATEGORIAS.map((tipo, i) => ({ tipo, color: COLORES[i], valor: sumarMontos(datos.obligaciones.filter(r => r.tipo === tipo)) }))
  let inicio = 0
  const segmentos = categorias.map(c => { const desde = inicio; const porcentaje = datos.totalObligaciones ? c.valor / datos.totalObligaciones * 100 : 0; inicio += porcentaje; return { ...c, desde, porcentaje } })
  return <div className="analytics-page panorama">
    <EncabezadoPagina titulo="Panorama financiero" texto="Obligaciones por fecha de vencimiento durante los últimos 12 meses.">
      <Link className={claseBoton('secundario')} to="/reportes">Consultar reportes <ArrowRight size={17} aria-hidden="true" /></Link>
    </EncabezadoPagina>
    <div className="analytics-period"><span>Mes seleccionado</span><SelectorMes valor={mes} onCambio={seleccionar} minimo={meses[0].mes} maximo={meses[11].mes} /></div>
    <div className="kpi-grid analytics-kpis">
      <Indicador etiqueta="Total del mes" valor={formatoSoles(datos.totalObligaciones)} nota="Obligaciones por vencimiento" destacado />
      <Indicador etiqueta="Saldo pendiente actual" valor={formatoSoles(datos.saldoActual)} tono="neutro" />
      <Indicador etiqueta="Pagado en el mes" valor={formatoSoles(liquidado)} tono="pag" />
      <Indicador etiqueta="Vencido" valor={formatoSoles(vencido)} tono="venc" />
    </div>
    <section className="panel panorama-chart reveal" aria-label="Evolución de obligaciones">
      <div className="panel-title"><div><h2>Evolución de obligaciones</h2><p>Importes por vencimiento en PEN · últimos 12 meses</p></div><strong>{formatoSoles(datos.totalObligaciones)}</strong></div>
      <div className="panorama-plot">
        <div className="panorama-axis">{escala.marcas.map(v => <span key={v}>{formatoSoles(v)}</span>)}</div>
        <div className="panorama-bars chart-exact">{meses.map(item => <button type="button" key={item.mes} onClick={() => seleccionar(item.mes)} aria-label={`${tituloMes(item.mes)}: ${formatoSoles(item.total)}`} aria-pressed={mes === item.mes} title={`${tituloMes(item.mes)} · ${formatoSoles(item.total)}`}><span className="chart-track"><span className="bar" style={{ height: `${escala.altura(item.total)}%` }} /></span><small>{item.mes.slice(5)}/{item.mes.slice(2, 4)}</small><span className="chart-tooltip" aria-hidden="true">{tituloMes(item.mes)} · {formatoSoles(item.total)}</span></button>)}</div>
      </div>
    </section>
    <div className="analytics-lower">
      <section className="panel analytics-list"><div className="panel-title"><div><h2>Obligaciones pendientes</h2><p>{tituloMes(mes)} · {datos.pendientes.length} obligaciones</p></div>{datos.pendientes.length > 5 && <button type="button" className="text-link" onClick={() => setMostrarTodas(!mostrarTodas)}>{mostrarTodas ? 'Ver menos' : 'Ver todas'}</button>}</div>{datos.pendientes.length ? (mostrarTodas ? datos.pendientes : datos.pendientes.slice(0, 5)).map(r => <Fila key={r.id} r={r} />) : <p className="analytics-empty">No hay obligaciones pendientes en este mes.</p>}</section>
      <section className="panel analytics-categories"><div className="panel-title"><div><h2>Distribución por categoría</h2><p>Total de obligaciones del mes</p></div></div>{datos.totalObligaciones > 0 ? <div className="category-chart"><div className="category-donut category-interactive"><svg viewBox="0 0 160 160" aria-label="Distribución por categoría">{segmentos.filter(c => c.valor > 0).map(c => <circle key={c.tipo} className={`category-segment ${categoriaActiva && categoriaActiva !== c.tipo ? 'is-muted' : ''}`} cx="80" cy="80" r="62" pathLength="100" fill="none" stroke={c.color} strokeWidth="22" strokeDasharray={`${Math.max(0, c.porcentaje - Math.min(.6, c.porcentaje * .25))} ${100 - Math.max(0, c.porcentaje - Math.min(.6, c.porcentaje * .25))}`} strokeDashoffset={-c.desde} transform="rotate(-90 80 80)" role="button" tabIndex="0" aria-label={`${c.tipo}: ${formatoSoles(c.valor)}, ${c.porcentaje.toFixed(1)}%`} onMouseEnter={() => setCategoriaActiva(c.tipo)} onMouseLeave={() => setCategoriaActiva(null)} onFocus={() => setCategoriaActiva(c.tipo)} onBlur={() => setCategoriaActiva(null)} onClick={() => setCategoriaActiva(c.tipo)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setCategoriaActiva(c.tipo) } }} />)}</svg><div className="category-center"><small>Total</small><strong>{formatoSoles(datos.totalObligaciones)}</strong></div></div><div className="category-legend">{segmentos.map(c => <button type="button" className={`category-row category-option ${categoriaActiva === c.tipo ? 'is-active' : ''}`} key={c.tipo} aria-pressed={categoriaActiva === c.tipo} onMouseEnter={() => setCategoriaActiva(c.tipo)} onMouseLeave={() => setCategoriaActiva(null)} onFocus={() => setCategoriaActiva(c.tipo)} onBlur={() => setCategoriaActiva(null)} onClick={() => setCategoriaActiva(c.tipo)}><span><i style={{ background: c.color }} />{c.tipo}</span><strong>{formatoSoles(c.valor)} <small>{c.porcentaje.toFixed(1)}%</small></strong></button>)}</div></div> : <p className="analytics-empty">No hay importes para distribuir en este mes.</p>}</section>
    </div>
  </div>
}

function TablaReporte({ titulo, descripcion, filas, pago, hoy, verComprobante }) {
  return <section className="panel report-section"><div className="report-section-head"><div><h2>{titulo}</h2><p>{descripcion}</p></div><span>{filas.length} {filas.length === 1 ? 'registro' : 'registros'}</span></div>
    {filas.length ? <div className="report-table-wrap"><table className="report-table"><thead><tr><th>Obligación</th><th>{pago ? 'Fecha de pago' : 'Vencimiento'}</th><th>Importe</th><th>{pago ? 'Medio' : 'Estado actual'}</th></tr></thead><tbody>{filas.map(r => { const Icono = iconoDeTipo(r.tipo); return <tr key={r.id}><td data-label="Obligación"><span className="report-name"><span className="report-icon"><Icono size={17} aria-hidden="true" /></span><span><strong>{r.empresa}</strong><small>{r.tipo}{r.concepto ? ` · ${r.concepto}` : ''}</small>{pago && r.pago?.referencia && <small>Referencia: {r.pago.referencia}</small>}{r.estado === 'Pagado' && <button type="button" className="voucher-link" onClick={() => verComprobante(r)}>Ver comprobante</button>}</span></span></td><td data-label={pago ? 'Fecha de pago' : 'Vencimiento'}>{formatoFecha(pago ? r.pago.fecha : r.fechaLimite)}</td><td data-label="Importe" className="report-amount">{formatoSoles(pago ? r.pago?.monto ?? r.monto : r.monto)}</td><td data-label={pago ? 'Medio' : 'Estado actual'}>{pago ? <span>{r.pago?.medio || '—'}{r.pago?.simulado ? ' · Simulado' : ''}</span> : <Insignia estado={estadoVisible(r, hoy)} tamano="sm" />}</td></tr> })}</tbody></table></div> : <div className="analytics-empty"><FileText size={20} aria-hidden="true" /> No hay registros en este periodo.</div>}</section>
}

export function ReportesPage() {
  const { recibos, preferencias } = useDatos()
  const hoy = hoyISO(), actual = hoy.slice(0, 7)
  const [mes, setMes] = useState(actual)
  const [comprobante, setComprobante] = useState(null)
  const fechas = recibos.flatMap(r => [r.fechaLimite, r.pago?.fecha]).filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && f.slice(0, 7) <= actual)
  const minimo = fechas.length ? fechas.sort()[0].slice(0, 7) : actual
  const datos = datosPeriodo(recibos, mes)
  const pdf = () => {
    const archivo = generarReportePdf({ ...datos, mes, hoy })
    const url = URL.createObjectURL(new Blob([archivo], { type: 'application/pdf' }))
    const enlace = document.createElement('a'); enlace.href = url; enlace.download = `reporte-pagos-castillo-${mes}.pdf`; enlace.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <div className="analytics-page reports-page">
    <EncabezadoPagina titulo="Reportes mensuales" texto="Obligaciones por vencimiento y pagos por fecha efectiva.">
      <div className="report-actions"><div><SelectorMes valor={mes} onCambio={setMes} minimo={minimo} maximo={actual} /><small>{mes === actual ? 'Periodo parcial' : 'Mes cerrado'}</small></div><Boton variante="primario" onClick={pdf}><Download size={17} aria-hidden="true" /> Descargar PDF</Boton></div>
    </EncabezadoPagina>
    <div className="report-kpis my-5"><Indicador etiqueta="Pagos efectuados" valor={formatoSoles(datos.totalPagado)} nota="Pagos realizados durante el mes seleccionado." destacado /><Indicador etiqueta="Total obligaciones del mes" valor={formatoSoles(datos.totalObligaciones)} nota="Importe original de las obligaciones con vencimiento en el período." tono="neutro" /><Indicador etiqueta="Saldo pendiente actual" valor={formatoSoles(datos.saldoActual)} nota="Importe aún por pagar de las obligaciones del período." tono="neutro" /></div>
    <TablaReporte titulo="Obligaciones con vencimiento en el periodo" descripcion="Los estados y el saldo son actuales; no existe una instantánea del cierre histórico." filas={datos.obligaciones} hoy={hoy} verComprobante={setComprobante} />
    <TablaReporte titulo="Pagos efectuados durante el periodo" descripcion="Incluye pagos por fecha efectiva, aunque su vencimiento pertenezca a otro mes." filas={datos.pagos} pago hoy={hoy} verComprobante={setComprobante} />
    <EnvioCorreo mes={mes} correo={preferencias?.correo_reportes} />
    <VisorComprobante recibo={comprobante} onCerrar={() => setComprobante(null)} />
  </div>
}

const ORIGEN = { automatico: 'automático', manual: 'manual' }
const momento = instante => instante ? `${formatoFecha(fechaLimaDeInstante(instante))} ${horaLima(instante)}` : ''
function textoEnvio(e) {
  const origen = ORIGEN[e.origen] ?? ''
  const cuando = momento(e.enviado_en ?? e.actualizado_en ?? e.creado_en)
  if (e.estado === 'enviado') return `Último envío ${origen}: aceptado por el servidor de correo el ${cuando}${e.destinatario ? ` para ${e.destinatario}` : ''}.`
  if (e.estado === 'procesando') return 'Hay un envío en curso.'
  if (e.estado === 'incierto') return `Último envío ${origen} (${cuando}): no se pudo confirmar si salió. Revisa la bandeja antes de reenviar.`
  if (e.estado === 'sin_destinatario') return `Último intento ${origen} (${cuando}): no se envió porque no había un correo configurado.`
  return `Último intento ${origen} (${cuando}): no se pudo enviar. Puedes reintentarlo.`
}

// Envío del reporte por correo: lo hace el servidor; aquí solo se pide, se confirma y se muestra el estado registrado.
function EnvioCorreo({ mes, correo }) {
  const [envios, setEnvios] = useState([])
  const [solicitud, setSolicitud] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState(null)
  const cargar = useCallback(async () => {
    try { setEnvios(await operaciones.enviosReporte(mes)) } catch { setEnvios([]) }
  }, [mes])
  useEffect(() => { setResultado(null); cargar() }, [cargar])
  const ultimo = envios[0]
  const reintento = ultimo && ['fallido', 'sin_destinatario'].includes(ultimo.estado)
  const enviar = async () => {
    setEnviando(true)
    try {
      const r = await operaciones.enviarReporte(mes, solicitud)
      setResultado(r.ok
        ? `El servidor de correo aceptó el reporte${r.destinatario ? ` para ${r.destinatario}` : ''}. La aceptación no garantiza la entrega final en la bandeja.`
        : r.estado === 'incierto' ? 'No se pudo confirmar si el correo salió. Revisa la bandeja y el registro antes de reenviar.'
        : r.estado === 'sin_destinatario' ? 'No hay un correo válido configurado para reportes.'
        : (r.error || 'No se pudo enviar el reporte. Inténtalo de nuevo.'))
    } finally {
      setEnviando(false); setSolicitud(null); cargar()
    }
  }
  return <section className="panel report-email" aria-labelledby="envio-correo-titulo">
    <div><h2 id="envio-correo-titulo">Envío por correo</h2><p>El reporte del mes anterior se envía automáticamente el día 1 de cada mes. {correo ? <>Destinatario: <strong>{correo}</strong>.</> : <>No hay un correo configurado: <Link className="text-link" to="/configuracion">configúralo</Link> para recibir los reportes.</>}</p></div>
    <form onSubmit={e => { e.preventDefault(); setResultado(null); setSolicitud(crypto.randomUUID()) }}>
      <Boton type="submit" disabled={!correo || enviando || ultimo?.estado === 'procesando'}>{reintento ? <RotateCcw size={17} aria-hidden="true" /> : <Mail size={17} aria-hidden="true" />} {enviando ? 'Enviando…' : reintento ? 'Reintentar envío' : `Enviar reporte de ${tituloMes(mes)}`}</Boton>
    </form>
    <p role="status">{resultado ?? (ultimo ? textoEnvio(ultimo) : 'Este mes aún no tiene envíos registrados.')}</p>
    <Ventana abierta={!!solicitud} onCerrar={() => { if (!enviando) setSolicitud(null) }} titulo="Enviar reporte por correo">
      <p>Se enviará el reporte de <strong>{tituloMes(mes)}</strong> a <strong>{correo}</strong>.</p>
      {ultimo?.estado === 'enviado' && <p className="mt-2">Este reporte ya se envió antes; se enviará otra copia.</p>}
      {ultimo?.estado === 'incierto' && <p className="mt-2">El último envío quedó sin confirmar. Revisa la bandeja antes de enviar otra copia.</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2"><Boton type="button" variante="fantasma" onClick={() => setSolicitud(null)} disabled={enviando}>Cancelar</Boton><Boton type="button" variante="primario" onClick={enviar} disabled={enviando}><Mail size={17} aria-hidden="true" /> {enviando ? 'Enviando…' : 'Enviar'}</Boton></div>
    </Ventana>
  </section>
}
