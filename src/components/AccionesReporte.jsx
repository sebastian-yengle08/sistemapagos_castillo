import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Mail, RotateCcw } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { operaciones } from '../data/datosReales'
import { datosPeriodo } from '../utils/analitica'
import { generarReportePdf } from '../utils/reportePdf'
import { fechaLimaDeInstante, formatoFecha, horaLima, hoyISO } from '../utils/fechas'
import { Boton, Ventana } from './ui'
import { tituloMes } from '../pages/Sprint2Common'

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

// Reporte mensual del Resumen: el PDF se genera en el navegador y el correo lo envía el servidor.
export default function AccionesReporte({ mes }) {
  const { recibos, preferencias } = useDatos()
  const correo = preferencias?.correo_reportes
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
  const pdf = () => {
    const archivo = generarReportePdf({ ...datosPeriodo(recibos, mes), mes, hoy: hoyISO() })
    const url = URL.createObjectURL(new Blob([archivo], { type: 'application/pdf' }))
    const enlace = document.createElement('a'); enlace.href = url; enlace.download = `reporte-pagos-castillo-${mes}.pdf`; enlace.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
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
  return <section className="resumen-reporte" aria-labelledby="resumen-reporte-titulo">
    <div>
      <h2 id="resumen-reporte-titulo">Reporte de {tituloMes(mes)}</h2>
      <p>{correo ? <>Destinatario: <strong>{correo}</strong>. </> : <>No hay un correo configurado: <Link className="text-link" to="/configuracion">configúralo</Link> para enviar reportes. </>}El reporte del mes anterior se envía automáticamente el día 1 de cada mes.</p>
      <p role="status">{resultado ?? (ultimo ? textoEnvio(ultimo) : 'Este mes aún no tiene envíos registrados.')}</p>
    </div>
    <div className="report-actions">
      <Boton variante="primario" onClick={pdf}><Download size={17} aria-hidden="true" /> Descargar PDF</Boton>
      <Boton disabled={!correo || enviando || ultimo?.estado === 'procesando'} onClick={() => { setResultado(null); setSolicitud(crypto.randomUUID()) }}>{reintento ? <RotateCcw size={17} aria-hidden="true" /> : <Mail size={17} aria-hidden="true" />} {enviando ? 'Enviando…' : reintento ? 'Reintentar envío' : 'Enviar al correo'}</Boton>
    </div>
    <Ventana abierta={!!solicitud} onCerrar={() => { if (!enviando) setSolicitud(null) }} titulo="Enviar reporte por correo">
      <p>Se enviará el reporte de <strong>{tituloMes(mes)}</strong> a <strong>{correo}</strong>.</p>
      {ultimo?.estado === 'enviado' && <p className="mt-2">Este reporte ya se envió antes; se enviará otra copia.</p>}
      {ultimo?.estado === 'incierto' && <p className="mt-2">El último envío quedó sin confirmar. Revisa la bandeja antes de enviar otra copia.</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2"><Boton variante="fantasma" onClick={() => setSolicitud(null)} disabled={enviando}>Cancelar</Boton><Boton variante="primario" onClick={enviar} disabled={enviando}><Mail size={17} aria-hidden="true" /> {enviando ? 'Enviando…' : 'Enviar'}</Boton></div>
    </Ventana>
  </section>
}
