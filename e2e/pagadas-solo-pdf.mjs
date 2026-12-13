// Etapa 3.4.C.3: las obligaciones pagadas solo se muestran individualmente en el reporte PDF.
// Prueba exclusivamente local (Vite 127.0.0.1:5173 + Supabase 127.0.0.1:55321). Bloquea cualquier otro origen.
// Registra un pago manual sintético con la cuenta asistente local. Guarda capturas en evidencias/etapa-3.4.C.3.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'

const app = 'http://127.0.0.1:5173'
const supabase = 'http://127.0.0.1:55321'
const env = leerVariables('.env.local')
const cuentas = leerVariables('.env.test.local')
assert.equal(env.VITE_SUPABASE_URL, supabase, 'Supabase debe ser exclusivamente local')
for (const rol of ['gerente', 'asistente']) validarCuenta(cuentas[`${rol.toUpperCase()}_EMAIL`], cuentas.CLAVE_SINTETICA, rol)
const carpeta = 'evidencias/etapa-3.4.C.3'
mkdirSync(carpeta, { recursive: true })
const VOUCHER = 'evidencias/etapa-3.5/e2e-gerente-mobile.png'
const VISTAS = { escritorio: { width: 1366, height: 900 }, movil: { width: 390, height: 844 } }

const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) })
const resultados = []
const ok = (caso) => { resultados.push(caso); console.log(`  ✔ ${caso}`) }

async function estado(page) {
  return page.evaluate(async () => {
    const m = await import('/src/data/datosReales.js')
    for (let i = 0; i < 100 && m.obtenerEstado().estado !== 'listo'; i++) await new Promise(r => setTimeout(r, 100))
    const e = m.obtenerEstado()
    return { recibos: e.recibos.map(r => ({ id: r.id, estado: r.estado, fechaLimite: r.fechaLimite, codigo: r.codigo, empresa: r.empresa, prestamoId: r.prestamoId ?? null, proveedorId: r.proveedorId ?? null, monto: r.monto, transaccion: r.transaccion?.estado ?? null })), prestamos: e.prestamos.map(p => ({ id: p.id })) }
  })
}
const hoyLima = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const hrefs = (page) => page.locator('a[href^="/recibos/"]').evaluateAll(as => as.map(a => a.getAttribute('href').split('/')[2]))

async function sesion(rol, vista) {
  const context = await browser.newContext({ serviceWorkers: 'block', viewport: VISTAS[vista], timezoneId: 'America/Lima' })
  await context.route('**/*', route => [app, supabase].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
  const page = await context.newPage()
  await page.goto(app + '/deudas')
  await page.locator('input[type=email]').fill(cuentas[`${rol.toUpperCase()}_EMAIL`])
  await page.locator('input[type=password]').fill(cuentas.CLAVE_SINTETICA)
  await page.locator('form').evaluate(f => f.requestSubmit())
  await page.waitForURL(app + '/deudas')
  await page.locator('.obligations-page').waitFor()
  return { context, page }
}

async function revisarRol(rol, vista) {
  console.log(`${rol} · ${vista}`)
  const { context, page } = await sesion(rol, vista)
  const hoy = hoyLima(), mes = hoy.slice(0, 7)
  const d = await estado(page)
  const pagadas = d.recibos.filter(r => r.estado === 'Pagado')
  const idsPagadas = new Set(pagadas.map(r => r.id))
  const esperadas = d.recibos.filter(r => r.estado !== 'Pagado' && r.fechaLimite.slice(0, 7) <= mes).map(r => r.id).sort()
  assert.ok(pagadas.some(r => r.fechaLimite.slice(0, 7) === mes || r.fechaLimite.slice(0, 7) < mes), 'Los datos locales deben incluir obligaciones pagadas')

  // Listado operativo
  await page.locator('.obligation-row').first().waitFor({ state: 'attached' }).catch(() => {})
  const visibles = (await hrefs(page.locator('.obligations-panel'))).sort()
  assert.deepEqual(visibles, esperadas, 'El listado debe contener exactamente las impagas del mes actual y anteriores')
  assert.ok(!visibles.some(id => idsPagadas.has(id)))
  if (d.recibos.some(r => r.estado !== 'Pagado' && r.fechaLimite.slice(0, 7) === mes)) ok('deuda impaga del mes actual visible')
  if (d.recibos.some(r => r.estado !== 'Pagado' && r.fechaLimite.slice(0, 7) < mes)) ok('deuda impaga de meses anteriores visible')
  ok('pagadas del mes actual y anteriores excluidas del listado')
  assert.equal(await page.getByText('Ver pagos registrados').count(), 0)
  ok('sin botón «Ver pagos registrados»')
  const opciones = await page.locator('.toolbar select option').allTextContents()
  assert.ok(!opciones.some(t => /pagad/i.test(t)), `Filtro de pagadas presente: ${opciones}`)
  ok('sin filtros de pagadas')
  await page.getByText('Incluir futuras').click()
  await page.waitForURL(u => u.searchParams.get('futuras') === '1')
  assert.ok(!(await hrefs(page.locator('.obligations-panel'))).some(id => idsPagadas.has(id)), 'Incluir futuras reincorporó pagadas')
  ok('«Incluir futuras» no muestra pagadas')
  await page.goto(app + '/deudas')
  await page.locator('.obligations-page').waitFor()
  await page.screenshot({ path: `${carpeta}/${rol}-${vista}-obligaciones.png`, fullPage: true })

  // Búsqueda por código y empresa de una pagada
  const muestra = pagadas[0]
  for (const texto of [muestra.codigo, muestra.empresa]) {
    await page.locator('input[type=search]').fill(texto)
    await page.waitForTimeout(150)
    assert.ok(!(await hrefs(page.locator('.obligations-panel'))).some(id => idsPagadas.has(id)), `La búsqueda «${texto}» mostró una pagada`)
  }
  ok('búsquedas sin obligaciones pagadas')

  // Rutas retiradas y acceso directo
  for (const ruta of ['/pagos', '/pagos/historial']) {
    await page.goto(app + ruta)
    await page.waitForURL(app + '/deudas')
  }
  ok('/pagos redirige a /deudas')
  await page.goto(app + `/recibos/${muestra.id}`)
  await page.getByRole('heading', { name: 'Obligación pagada' }).waitFor()
  assert.equal(await page.getByText('Corregir pago').count(), 0)
  assert.equal(await page.getByText('Ver comprobante de pago').count(), 0)
  await page.screenshot({ path: `${carpeta}/${rol}-${vista}-url-directa-pagada.png` })
  ok('detalle de pagada por URL directa bloqueado')

  // Préstamos
  const conPagadas = d.prestamos.find(p => pagadas.some(r => r.prestamoId === p.id))
  if (conPagadas) {
    await page.goto(app + `/prestamos/${conPagadas.id}`)
    await page.locator('.loan-schedule').waitFor()
    assert.equal(await page.getByRole('button', { name: /^Pagadas/ }).count(), 0)
    const ids = await hrefs(page.locator('.loan-schedule'))
    assert.ok(!ids.some(id => idsPagadas.has(id)), 'El cronograma muestra cuotas pagadas')
    const pendientesPrestamo = d.recibos.filter(r => r.prestamoId === conPagadas.id && r.estado !== 'Pagado').length
    assert.equal(new Set(ids).size, pendientesPrestamo)
    await page.screenshot({ path: `${carpeta}/${rol}-${vista}-prestamo.png`, fullPage: true })
    ok('préstamo sin cuotas pagadas ni filtro de pagadas')
  }

  // Proveedores: revisar cada ficha con obligaciones
  await page.goto(app + '/proveedores')
  await page.locator('.providers-page').waitFor()
  const filas = page.locator('.provider-row')
  for (let i = 0; i < await filas.count(); i++) {
    await filas.nth(i).click()
    assert.ok(!(await hrefs(page.locator('.provider-detail'))).some(id => idsPagadas.has(id)), 'Proveedor muestra una pagada')
    if (vista === 'movil' && await page.locator('.provider-back').isVisible()) await page.locator('.provider-back').click()
  }
  ok('proveedores sin obligaciones pagadas')

  // Dashboard
  await page.goto(app + '/dashboard')
  await page.locator('.dashboard h1').waitFor()
  assert.ok(!(await hrefs(page)).some(id => idsPagadas.has(id)))
  if (rol === 'gerente') {
    assert.equal(await page.locator('.bar-chart button').count(), 12)
    await page.locator('.bar-chart button').nth(10).click()
    await page.locator('.month-toggle').click()
    assert.ok(!(await hrefs(page)).some(id => idsPagadas.has(id)))
    ok('dashboard: gráfico de 12 meses y detalle mensual sin pagadas')
  } else ok('dashboard sin pagadas')
  await page.screenshot({ path: `${carpeta}/${rol}-${vista}-dashboard.png`, fullPage: true })

  // Reportes (solo gerente)
  if (rol === 'gerente') {
    await page.goto(app + '/reportes')
    await page.locator('.reports-page').waitFor()
    assert.equal(await page.getByText('Ver comprobante').count(), 0)
    assert.equal(await page.getByText('Pagos efectuados durante el periodo').count(), 0)
    assert.equal(await page.locator('.report-table .badge, .report-table [class*=pag]').filter({ hasText: 'Pagado' }).count(), 0)
    const descarga = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Descargar PDF' }).click()
    const pdf = await descarga
    assert.match(pdf.suggestedFilename(), /^reporte-pagos-castillo-\d{4}-\d{2}\.pdf$/)
    await page.screenshot({ path: `${carpeta}/${rol}-${vista}-reportes.png`, fullPage: true })
    ok('reportes: sin pagadas individuales en pantalla; PDF descargable')
  } else {
    await page.goto(app + '/reportes')
    await page.waitForURL(app + '/')
  }
  await context.close()
}

async function pagoManual() {
  console.log('asistente · pago manual')
  const { context, page } = await sesion('asistente', 'escritorio')
  const mes = hoyLima().slice(0, 7)
  const d = await estado(page)
  const objetivo = d.recibos.find(r => r.estado !== 'Pagado' && !r.prestamoId && !r.transaccion && r.fechaLimite.slice(0, 7) <= mes)
  assert.ok(objetivo, 'Se necesita una obligación impaga sin préstamo')
  const kpi = async () => page.locator('.kpi-grid').first().innerText()
  const antes = await kpi()
  assert.ok((await hrefs(page.locator('.obligations-panel'))).includes(objetivo.id))
  await page.locator(`.obligations-panel a[href="/recibos/${objetivo.id}"]`).click()
  await page.getByRole('button', { name: 'Registrar pago manual' }).click()
  const medios = page.getByRole('radiogroup', { name: 'Medio de pago' }).locator('button')
  if (await medios.count()) await medios.first().click()
  await page.locator('input[type=file]').last().setInputFiles(VOUCHER)
  try {
    await page.getByRole('button', { name: 'Confirmar pago' }).click({ timeout: 15000 })
    await page.getByRole('heading', { name: 'Pago registrado' }).waitFor({ timeout: 20000 })
  } catch (error) {
    await page.screenshot({ path: `${carpeta}/fallo-pago-manual.png`, fullPage: true })
    throw error
  }
  await page.getByRole('button', { name: 'Listo' }).click()
  await page.waitForURL(u => u.pathname === '/deudas')
  await page.waitForFunction(id => !document.querySelector(`.obligations-panel a[href="/recibos/${id}"]`), objetivo.id)
  assert.notEqual(await kpi(), antes, 'Los indicadores no se actualizaron tras el pago')
  await page.screenshot({ path: `${carpeta}/asistente-escritorio-tras-pago.png`, fullPage: true })
  ok('la obligación desaparece tras el pago manual y los indicadores se actualizan')
  await page.goto(app + `/recibos/${objetivo.id}`)
  await page.getByRole('heading', { name: 'Obligación pagada' }).waitFor()
  ok('la obligación recién pagada tampoco es accesible por URL')
  await context.close()
}

try {
  for (const rol of ['gerente', 'asistente']) for (const vista of Object.keys(VISTAS)) await revisarRol(rol, vista)
  await pagoManual()
  console.log(`\n${resultados.length} verificaciones aprobadas`)
} finally { await browser.close() }
