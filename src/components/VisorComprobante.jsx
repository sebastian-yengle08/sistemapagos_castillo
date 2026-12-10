import { useEffect, useState } from 'react'
import { Download, ZoomIn, ZoomOut } from 'lucide-react'
import { urlFotoValida } from '../data/persistencia'
import { Boton, Ventana } from './ui'

const fuentePermitida = url => typeof url === 'string' && (urlFotoValida(url) || /^data:application\/pdf;base64,/i.test(url))

export default function VisorComprobante({ recibo, onCerrar }) {
  const [archivo, setArchivo] = useState(null)
  const [situacion, setSituacion] = useState('cargando')
  const [ampliado, setAmpliado] = useState(false)
  useEffect(() => {
    if (!recibo) return undefined
    const fuente = recibo.pago?.foto
    setArchivo(null); setAmpliado(false)
    if (!fuentePermitida(fuente)) { setSituacion('no-disponible'); return undefined }
    setSituacion('cargando')
    const controlador = new AbortController()
    let objeto, activo = true
    fetch(fuente, { signal: controlador.signal }).then(res => {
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
  }, [recibo])
  return <Ventana abierta={!!recibo} onCerrar={onCerrar} titulo="Comprobante de pago" ancho="max-w-4xl" className="voucher-viewer">
    <h2 className="voucher-title">Comprobante de pago</h2>
    {recibo && <p className="voucher-subtitle">{recibo.empresa}</p>}
    {situacion === 'cargando' && <p role="status" className="voucher-message">Cargando comprobante…</p>}
    {situacion === 'no-disponible' && <p role="status" className="voucher-message">El comprobante no está disponible o su formato no es compatible.</p>}
    {situacion === 'listo' && archivo && <>
      <div className="voucher-actions"><Boton onClick={() => setAmpliado(!ampliado)}>{ampliado ? <ZoomOut size={17} aria-hidden="true" /> : <ZoomIn size={17} aria-hidden="true" />}{ampliado ? 'Reducir' : 'Ampliar'}</Boton><a className="btn btn-secondary" href={archivo.url} download={`comprobante.${archivo.extension}`}><Download size={17} aria-hidden="true" /> Descargar</a>{archivo.pdf && <a className="btn btn-ghost" href={archivo.url} target="_blank" rel="noopener noreferrer">Abrir PDF</a>}</div>
      <div className="voucher-preview">{archivo.pdf ? <iframe title="Comprobante PDF" src={`${archivo.url}#zoom=${ampliado ? 150 : 100}`} /> : <img className={ampliado ? 'is-zoomed' : ''} src={archivo.url} alt={`Comprobante de ${recibo?.empresa || 'pago'}`} onError={() => setSituacion('no-disponible')} />}</div>
    </>}
  </Ventana>
}
