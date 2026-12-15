// E2E de solo lectura: el reloj simulado afecta únicamente al navegador de prueba.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'

const app = 'http://127.0.0.1:5173', supabase = 'http://127.0.0.1:55321'
const env = leerVariables('.env.local'), cuentas = leerVariables('.env.test.local')
assert.equal(env.VITE_SUPABASE_URL, supabase, 'Solo se permite Supabase local')
validarCuenta(cuentas.GERENTE_EMAIL, cuentas.CLAVE_SINTETICA, 'gerente')
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe' })
try {
  const context = await browser.newContext({ serviceWorkers: 'block' })
  await context.route('**/*', route => [app, supabase].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
  const page = await context.newPage()
  const errores = []
  page.on('pageerror', error => errores.push(error.message))
  await page.goto(app)
  await page.locator('input[type=email]').fill(cuentas.GERENTE_EMAIL)
  await page.locator('input[type=password]').fill(cuentas.CLAVE_SINTETICA)
  await page.locator('form').evaluate(form => form.requestSubmit())
  await page.waitForURL('**/deudas')
  await page.goto(`${app}/dashboard`)
  await page.locator('.resumen-chart button[data-mes]').first().waitFor()
  const datos = await page.evaluate(async () => {
    const { cliente } = await import('/src/auth/cliente.js')
    const { data, error } = await cliente.from('recibos').select('fecha_limite,estado').is('cancelado_en', null)
    if (error) throw Error(error.message)
    return data
  })
  const mesActual = await page.locator('.resumen-chart button[data-mes]').last().getAttribute('data-mes')
  const mesDesplazado = (mes, desplazamiento) => {
    const [ano, numero] = mes.split('-').map(Number)
    return new Date(Date.UTC(ano, numero - 1 + desplazamiento, 15, 12)).toISOString().slice(0, 7)
  }
  let escenario
  for (let desplazamiento = 1; desplazamiento <= 11 && !escenario; desplazamiento++) {
    const fin = mesDesplazado(mesActual, desplazamiento)
    const meses = Array.from({ length: 12 }, (_, i) => mesDesplazado(fin, i - 11))
    const filas = mes => datos.filter(r => r.fecha_limite?.slice(0, 7) === mes)
    const vacio = meses.find(mes => filas(mes).length === 0)
    const pagado = meses.find(mes => filas(mes).length > 0 && filas(mes).every(r => r.estado === 'Pagado'))
    const pendiente = meses.find(mes => filas(mes).some(r => r.estado !== 'Pagado'))
    if (vacio && pagado && pendiente) escenario = { fin, vacio, pagado, pendiente }
  }
  assert.ok(escenario, 'Se necesita una ventana con un mes vacío, uno pagado y uno pendiente')
  await page.clock.setFixedTime(new Date(`${escenario.fin}-15T12:00:00Z`))
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Obligaciones' }).click()
  await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Resumen' }).click()
  const barras = page.locator('.resumen-chart button[data-mes]')
  await barras.first().waitFor()
  assert.equal(await barras.count(), 12)
  await page.locator(`.resumen-chart button[data-mes="${escenario.vacio}"]`).click()
  await page.getByRole('heading', { name: /^Deuda por entidad/ }).waitFor()
  assert.equal(await page.getByText('No hay obligaciones registradas en este mes.').count(), 1)
  assert.equal(await page.locator('.resumen-chart .chart-col').count(), 0)
  await page.getByRole('button', { name: 'Volver' }).click()
  await barras.first().waitFor()
  assert.equal(await page.locator('.month-select select').inputValue(), escenario.vacio)
  for (const indice of [0, 1, 2]) {
    const valor = (await page.locator('.month-breakdown dd').nth(indice).innerText()).replace(/\s/g, '')
    assert.equal(valor, 'S/0.00', `Indicador ${indice} del mes vacío`)
  }
  assert.equal(await page.getByText('No hay obligaciones con vencimiento en este mes.').count(), 1)
  assert.equal(await page.getByText('Todas las obligaciones de este mes están pagadas.').count(), 0)
  assert.doesNotMatch(await page.locator('.resumen-chart').innerText(), /NaN|Infinity|infinito/i)
  await page.locator('.month-select select').selectOption(escenario.pagado)
  assert.equal(await page.getByText('Todas las obligaciones de este mes están pagadas.').count(), 1)
  assert.equal(await page.getByText('No hay obligaciones con vencimiento en este mes.').count(), 0)
  await page.locator('.month-select select').selectOption(escenario.pendiente)
  assert.equal(await page.locator('.month-select select').inputValue(), escenario.pendiente)
  assert.ok(await page.locator('.list-panel .debt-row').count() > 0, 'El mes con obligaciones debe mostrar detalle')
  assert.equal(errores.length, 0, `Errores JavaScript: ${errores.join('; ')}`)
  console.log(`E2E aprobado: vacío=${escenario.vacio}, completamente pagado=${escenario.pagado}, con pendientes=${escenario.pendiente}. Sin escrituras en Supabase ni errores JavaScript.`)
  await context.close()
} finally { await browser.close() }
