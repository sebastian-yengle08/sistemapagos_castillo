import { Ventana } from './ui'
import VistaComprobante, { useComprobanteGuardado } from './VistaComprobante'

export default function VisorComprobante({ recibo, onCerrar }) {
  const { archivo, situacion, marcarNoDisponible } = useComprobanteGuardado(recibo ? (recibo.pago?.fotoPath ?? null) : undefined)
  return <Ventana abierta={!!recibo} onCerrar={onCerrar} titulo="Comprobante de pago" ancho="max-w-4xl" className="voucher-viewer">
    <h2 className="voucher-title">Comprobante de pago</h2>
    {recibo && <p className="voucher-subtitle">{recibo.empresa}</p>}
    {situacion === 'cargando' && <p role="status" className="voucher-message">Cargando comprobante…</p>}
    {situacion === 'no-disponible' && <p role="status" className="voucher-message">El comprobante no está disponible o su formato no es compatible.</p>}
    {situacion === 'listo' && archivo && <VistaComprobante archivo={archivo} alt={`Comprobante de ${recibo?.empresa || 'pago'}`} descargar onError={marcarNoDisponible} />}
  </Ventana>
}
