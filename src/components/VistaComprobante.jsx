// Vista del comprobante (imagen o PDF) con Ampliar/Reducir. La usan el visor de pagos registrados
// y el paso de verificación al registrar un pago.
import { useEffect, useState } from 'react'
import { Download, ZoomIn, ZoomOut } from 'lucide-react'
import { operaciones } from '../data/datosReales'
import { Boton } from './ui'

/**
 * Descarga un comprobante ya guardado (ruta en Storage) y lo deja listo para mostrar.
 * ruta === undefined: no hace nada (por ejemplo, con el visor cerrado). ruta vacía: no disponible.
 */
export function useComprobanteGuardado(ruta) {
  const [archivo, setArchivo] = useState(null)
  const [situacion, setSituacion] = useState('cargando')
  useEffect(() => {
    if (ruta === undefined) return undefined
    setArchivo(null)
    if (!ruta) { setSituacion('no-disponible'); return undefined }
    setSituacion('cargando')
    const controlador = new AbortController()
    let objeto, activo = true
    operaciones.urlFirmada(ruta).then(fuente => fetch(fuente, { signal: controlador.signal })).then(res => {
      if (!res.ok) throw new Error('No disponible')
      return res.blob()
    }).then(blob => {
      if (!activo) return
      const tipo = blob.type.toLowerCase().split(';')[0]
      if (!(tipo === 'application/pdf' || /^image\/(png|jpeg|gif|webp|avif)$/.test(tipo))) throw new Error('Formato no compatible')
      objeto = URL.createObjectURL(blob)
      setArchivo({ url: objeto, pdf: tipo === 'application/pdf', extension: tipo === 'application/pdf' ? 'pdf' : tipo.split('/')[1] })
      setSituacion('listo')
    }).catch(error => { if (error.name !== 'AbortError') setSituacion('no-disponible') })
    return () => { activo = false; controlador.abort(); if (objeto) URL.revokeObjectURL(objeto) }
  }, [ruta])
  return { archivo, situacion, marcarNoDisponible: () => setSituacion('no-disponible') }
}

/** archivo: { url, pdf, extension }. Ampliar/Reducir, y opcionalmente Descargar y Abrir PDF. */
export default function VistaComprobante({ archivo, alt, descargar = false, onError, className = '' }) {
  const [ampliado, setAmpliado] = useState(false)
  useEffect(() => setAmpliado(false), [archivo?.url])
  return <div className={className}>
    <div className="voucher-actions">
      <Boton onClick={() => setAmpliado(!ampliado)} aria-pressed={ampliado}>{ampliado ? <ZoomOut size={17} aria-hidden="true" /> : <ZoomIn size={17} aria-hidden="true" />}{ampliado ? 'Reducir' : 'Ampliar'}</Boton>
      {descargar && <a className="btn btn-secondary" href={archivo.url} download={`comprobante.${archivo.extension}`}><Download size={17} aria-hidden="true" /> Descargar</a>}
      {archivo.pdf && <a className="btn btn-ghost" href={archivo.url} target="_blank" rel="noopener noreferrer">Abrir PDF</a>}
    </div>
    <div className="voucher-preview">{archivo.pdf ? <iframe title="Comprobante PDF" src={`${archivo.url}#zoom=${ampliado ? 150 : 100}`} /> : <img className={ampliado ? 'is-zoomed' : ''} src={archivo.url} alt={alt} onError={onError} />}</div>
  </div>
}
