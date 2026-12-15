// Copia a public/ocr los archivos de Tesseract (worker, núcleo WASM y modelo en español)
// para que la lectura del voucher funcione sin depender de CDNs externos.
import { copyFileSync, mkdirSync } from 'node:fs'
const destino = 'public/ocr'
mkdirSync(destino, { recursive: true })
const archivos = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  ['node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'],
  ['node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'spa.traineddata.gz'],
]
for (const [origen, nombre] of archivos) copyFileSync(origen, `${destino}/${nombre}`)
console.log(`OCR: ${archivos.length} archivos copiados a ${destino}`)
