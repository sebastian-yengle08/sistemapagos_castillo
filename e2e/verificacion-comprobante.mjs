// Verificación del comprobante antes de registrar un pago (RegistrarPagoModal).
// Datos y operaciones simulados: no usa Supabase ni Storage reales.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import tailwindcss from '@tailwindcss/vite'

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0 },
  plugins: [tailwindcss(), {
    name: 'datos-sinteticos',
    enforce: 'pre',
    load(id) {
      if (id === '\0datos-prueba') return `
        window.llamadas = [];
        export const recibos = [
          { id: 'r1', tipo: 'Servicio', empresa: 'SEDALIB', codigo: 'SUM-123', titular: 'Juan Pérez', fechaLimite: '2026-01-10', monto: 108.3, estado: 'Pendiente' },
          { id: 'c3', tipo: 'Préstamo', empresa: 'Banco Uno', codigo: 'PRE-0001-C3/12', prestamoId: 'p1', cuota: 3, fechaLimite: '2026-01-15', monto: 500, estado: 'Pendiente' }
        ];
        export const prestamos = [{ id: 'p1', entidad: 'Banco Uno', numCuotas: 12 }];
        export const operaciones = {
          subir: async blob => { window.llamadas.push(['subir', blob.type]); await new Promise(r => setTimeout(r, 300)); return 'vouchers/prueba' },
          registrar: async (id, d) => { window.llamadas.push(['registrar', id, d]) },
          corregir: async (id, d) => { window.llamadas.push(['corregir', id, d]) },
          urlFirmada: async () => 'about:blank',
        };
        export const refrescarDatos = async () => {};
      `
      if (id === '\0use-datos-prueba') return `import { recibos, prestamos } from '\0datos-prueba'; export const useDatos = () => ({ recibos, prestamos, proveedores: [] })`
      if (id === '\0entrada-prueba') return `
        import React from 'react'; import { createRoot } from 'react-dom/client';
        import { recibos } from '\0datos-prueba';
        import RegistrarPagoModal from '/src/components/RegistrarPagoModal.jsx';
        const recibo = recibos.find(r => r.id === new URLSearchParams(location.search).get('r'));
        createRoot(document.getElementById('root')).render(React.createElement(RegistrarPagoModal, { recibo, onCerrar: () => { window.cerrado = true } }));
      `
    },
    configureServer(s) {
      s.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/prueba')) { res.setHeader('Content-Type', 'text/html'); res.end('<link rel="stylesheet" href="/src/index.css"><div id="root"></div><script type="module" src="/entrada-prueba"></script>'); return }
        next()
      })
    },
    resolveId: { handler(source, importer) {
      if (source === '/entrada-prueba') return '\0entrada-prueba'
      const deModal = importer?.endsWith('RegistrarPagoModal.jsx') || importer?.endsWith('VistaComprobante.jsx')
      if (deModal && source === '../data/datosReales') return '\0datos-prueba'
      if (deModal && source === '../data/useDatos') return '\0use-datos-prueba'
      if (source === '\0datos-prueba') return source
    } },
  }],
})

// PDF mínimo para el selector de archivo; la imagen del voucher se dibuja en el navegador
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n')

await server.listen()
const base = `http://127.0.0.1:${server.httpServer.address().port}/prueba`
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE })
const capturas = process.env.CAPTURAS_DIR

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const dialogo = () => page.getByRole('dialog')
  const llamadas = () => page.evaluate(() => window.llamadas)
  const archivo = page.locator('input[type=file][accept*="pdf"]')

  // --- Recibo de servicio con foto ---
  await page.goto(`${base}?r=r1`)
  await dialogo().waitFor()

  // Datos inválidos: no entra a la verificación y muestra los errores de siempre
  await page.getByRole('button', { name: 'Revisar pago' }).click()
  assert.match(await dialogo().innerText(), /Elige cómo se pagó\./)
  assert.match(await dialogo().innerText(), /Sube el comprobante\./)
  assert.equal(await dialogo().getAttribute('aria-label'), 'Registrar pago')

  await page.getByRole('radio', { name: 'Yape' }).click()
  const png = Buffer.from(await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 900
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 900); x.fillStyle = '#111'
    x.font = 'bold 40px sans-serif'; x.fillText('SEDALIB', 40, 90); x.font = '28px sans-serif'
    ;['Suministro: SUM-123', 'Titular: Juan Pérez', 'Medio: Yape', 'Total: S/ 108.30'].forEach((t, i) => x.fillText(t, 40, 180 + i * 64))
    return c.toDataURL('image/png').split(',')[1]
  }), 'base64')
  await archivo.setInputFiles({ name: 'voucher.png', mimeType: 'image/png', buffer: png })
  await page.getByAltText('Comprobante', { exact: true }).waitFor()
  const fechaAntes = await page.locator('#pago-fecha').inputValue()

  await page.getByRole('button', { name: 'Revisar pago' }).click()
  await page.getByRole('heading', { name: 'Revisar pago' }).waitFor()
  assert.equal(await dialogo().getAttribute('aria-label'), 'Revisar pago')
  // (a) nada se subió ni registró todavía
  assert.deepEqual(await llamadas(), [])
  const imagen = page.getByAltText('Comprobante del pago a SEDALIB')
  await imagen.waitFor()
  const datos = (await page.locator('dl').innerText()).replace(/\s+/g, ' ')
  for (const texto of ['Servicio', 'SEDALIB', 'SUM-123', 'Juan Pérez', 'Yape', 'Total a registrar', 'S/ 108.30']) assert.ok(datos.includes(texto), `falta ${texto}`)
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), 'Revisar pago')

  // Escritorio: dos columnas, el comprobante más ancho que los datos
  const caja = async nombre => page.getByRole('region', { name: nombre }).boundingBox()
  let comp = await caja('Comprobante'), dat = await caja('Datos del pago')
  assert.ok(dat.x > comp.x + comp.width - 1 && Math.abs(dat.y - comp.y) < 2 && comp.width > dat.width, `esperaba dos columnas: ${JSON.stringify([comp, dat])}`)
  if (capturas) {
    await page.waitForTimeout(600)
    await page.screenshot({ path: `${capturas}/verificacion-1440.png` })
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    await page.waitForTimeout(500)
    await page.screenshot({ path: `${capturas}/verificacion-1440-oscuro.png` })
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'))
  }

  // Ampliar/Reducir
  const ampliar = page.getByRole('button', { name: 'Ampliar' })
  await ampliar.click()
  assert.equal(await page.getByRole('button', { name: 'Reducir' }).getAttribute('aria-pressed'), 'true')

  // (b) "Volver y corregir" conserva los datos y la foto
  await page.getByRole('button', { name: 'Volver y corregir' }).click()
  await page.getByRole('heading', { name: 'Registrar pago' }).waitFor()
  assert.equal(await page.getByRole('radio', { name: 'Yape' }).getAttribute('aria-checked'), 'true')
  assert.equal(await page.locator('#pago-fecha').inputValue(), fechaAntes)
  await page.getByAltText('Comprobante', { exact: true }).waitFor()

  // Escape en la verificación vuelve al formulario sin cerrar
  await page.getByRole('button', { name: 'Revisar pago' }).click()
  await page.getByRole('heading', { name: 'Revisar pago' }).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('heading', { name: 'Registrar pago' }).waitFor()
  assert.equal(await page.evaluate(() => window.cerrado), undefined)

  // Un cambio obliga a verificar otra vez: el nuevo medio aparece en la verificación
  await page.getByRole('radio', { name: 'Plin' }).click()
  await page.getByRole('button', { name: 'Revisar pago' }).click()
  await page.getByRole('heading', { name: 'Revisar pago' }).waitFor()
  assert.match(await page.locator('dl').innerText(), /Plin/)

  // (c) Confirmar sube una vez y registra una vez, aunque se pulse dos veces
  await page.getByRole('button', { name: 'Confirmar pago' }).evaluate(boton => { boton.click(); boton.click() })
  await page.getByRole('heading', { name: 'Pago registrado' }).waitFor()
  const hechas = await llamadas()
  assert.deepEqual(hechas.map(l => l[0]), ['subir', 'registrar'])
  assert.equal(hechas[0][1], 'image/jpeg')
  assert.equal(hechas[1][1], 'r1')
  assert.equal(hechas[1][2].medio, 'Plin')
  assert.equal(hechas[1][2].fotoPath, 'vouchers/prueba')

  // --- (d) Cuota de préstamo con PDF y mora ---
  async function revisarCuotaConPdf(p) {
    await p.goto(`${base}?r=c3`)
    await p.getByRole('dialog').waitFor()
    await p.getByRole('radio', { name: 'Transferencia' }).click()
    await p.getByText('Agregar mora/interés').click()
    await p.locator('#pago-interes').fill('25')
    await p.locator('input[type=file][accept*="pdf"]').setInputFiles({ name: 'voucher.pdf', mimeType: 'application/pdf', buffer: pdf })
    await p.getByText('Comprobante seleccionado').waitFor()
    await p.getByRole('button', { name: 'Revisar pago' }).click()
    await p.getByRole('heading', { name: 'Revisar pago' }).waitFor()
    await p.locator('iframe[title="Comprobante PDF"]').waitFor()
    await p.waitForTimeout(600) // fin de la animación de entrada
  }
  await revisarCuotaConPdf(page)
  assert.equal(await page.getByRole('link', { name: 'Abrir PDF' }).getAttribute('target'), '_blank')
  const datosCuota = (await page.locator('dl').innerText()).replace(/\s+/g, ' ')
  for (const texto of ['Entidad del préstamo', 'Banco Uno', 'Cuota 3 de 12', 'PRE-0001-C3/12', 'Mora o interés', 'S/ 25.00', 'S/ 525.00']) assert.ok(datosCuota.includes(texto), `falta ${texto}`)
  assert.deepEqual(await llamadas(), [])

  // --- (e) Móvil 390 px: una columna, comprobante primero y botones alcanzables ---
  const movil = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await revisarCuotaConPdf(movil)
  const cajaMovil = async nombre => movil.getByRole('region', { name: nombre }).boundingBox()
  comp = await cajaMovil('Comprobante'); dat = await cajaMovil('Datos del pago')
  assert.ok(dat.y >= comp.y + comp.height - 1 && Math.abs(dat.x - comp.x) < 2, 'esperaba una columna con el comprobante arriba')
  const confirmar = await movil.getByRole('button', { name: 'Confirmar pago' }).boundingBox()
  if (capturas) {
    await movil.screenshot({ path: `${capturas}/verificacion-390.png` })
    await movil.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
    await movil.waitForTimeout(500)
    await movil.screenshot({ path: `${capturas}/verificacion-390-oscuro.png` })
  }
  assert.ok(confirmar.y >= 0 && confirmar.y + confirmar.height <= 844 && confirmar.height >= 44, `el botón Confirmar debe verse en pantalla: ${JSON.stringify(confirmar)}`)
  for (const nombre of ['Volver y corregir', 'Cambiar comprobante']) {
    const b = await movil.getByRole('button', { name: nombre }).boundingBox()
    assert.ok(b.y + b.height <= 844 && b.height >= 44, `${nombre} debe verse en pantalla`)
  }

  console.log('Verificación del comprobante: validación, volver, Escape, confirmar una vez, PDF de cuota y móvil OK')
} finally {
  await browser.close()
  await server.close()
}
