// Obtiene el texto de un voucher en el navegador (nada sale del dispositivo).
// - PDF: primero intenta el texto incrustado; si casi no hay, renderiza la 1.ª página y aplica OCR.
// - Imagen: OCR con Tesseract en español.
// Los archivos de Tesseract se sirven desde /ocr (ver scripts/copiar-ocr.mjs), sin CDNs externos.

let trabajador = null

async function obtenerTrabajador() {
  if (!trabajador) {
    trabajador = (async () => {
      const { createWorker } = await import('tesseract.js')
      return createWorker('spa', 1, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr',
        langPath: '/ocr',
        gzip: true,
        workerBlobURL: false,
      })
    })().catch((error) => {
      trabajador = null
      throw error
    })
  }
  return trabajador
}

async function ocr(imagen) {
  const worker = await obtenerTrabajador()
  const { data } = await worker.recognize(imagen)
  return data.text ?? ''
}

async function textoDePdf(blob) {
  const pdfjs = await import('pdfjs-dist')
  const { default: urlTrabajador } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = urlTrabajador
  const documento = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise
  try {
    const pagina = await documento.getPage(1)
    const contenido = await pagina.getTextContent()
    const texto = contenido.items.map((i) => i.str).join(' ')
    if (texto.replace(/\s/g, '').length >= 30) return texto
    // PDF escaneado: se dibuja la página y se lee con OCR.
    const vista = pagina.getViewport({ scale: 2 })
    const lienzo = document.createElement('canvas')
    lienzo.width = vista.width
    lienzo.height = vista.height
    await pagina.render({ canvasContext: lienzo.getContext('2d'), viewport: vista, canvas: lienzo }).promise
    return ocr(lienzo)
  } finally {
    documento.destroy()
  }
}

/** Devuelve el texto del voucher (cadena vacía si no hay nada legible). Lanza si falla la carga. */
export async function leerTextoVoucher(archivo) {
  return archivo.type === 'application/pdf' ? textoDePdf(archivo) : ocr(archivo)
}
