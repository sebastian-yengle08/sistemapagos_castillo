// Prueba focalizada contra Supabase local; solo lectura y sin exponer credenciales.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'
const app = 'http://127.0.0.1:5173', supabase = 'http://127.0.0.1:55321'
const env = leerVariables('.env.local'), cuentas = leerVariables('.env.test.local')
assert.equal(env.VITE_SUPABASE_URL, supabase)
const browser = await chromium.launch({headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe'})
try {
  for (const rol of ['gerente', 'asistente']) {
    validarCuenta(cuentas[`${rol.toUpperCase()}_EMAIL`], cuentas.CLAVE_SINTETICA, rol)
    const context = await browser.newContext({serviceWorkers:'block'})
    await context.route('**/*', route => [app, supabase].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
    const page = await context.newPage()
    await page.goto(app)
    await page.locator('input[type=email]').fill(cuentas[`${rol.toUpperCase()}_EMAIL`])
    await page.locator('input[type=password]').fill(cuentas.CLAVE_SINTETICA)
    await page.locator('form').evaluate(form => form.requestSubmit())
    await page.waitForURL('**/deudas')
    const nav = page.getByRole('navigation',{name:'Navegación principal'})
    await nav.locator('a').first().waitFor()
    const labels = await nav.locator('a').allTextContents()
    assert.deepEqual(labels.map(x => x.trim()), rol === 'gerente' ? ['Obligaciones','Resumen','Préstamos','Medios de pago','Proveedores','Configuración'] : ['Obligaciones','Resumen','Préstamos','Proveedores','Medios de pago','Configuración'])
    await nav.getByRole('link',{name:'Resumen'}).click()
    await page.getByRole('heading',{name: rol === 'gerente' ? 'Resumen financiero' : 'Resumen operativo'}).waitFor()
    if (rol === 'asistente') {
      assert.equal(await page.locator('.resumen-chart').count(),0)
      assert.equal(await page.getByRole('button',{name:'Descargar PDF'}).count(),0)
      assert.equal(await page.getByRole('button',{name:'Enviar al correo'}).count(),0)
      await page.goto(`${app}/estadisticas`)
      await page.waitForURL('**/deudas')
      for (const ruta of ['/reportes','/historial']) {
        await page.goto(app + ruta)
        await page.waitForURL('**/dashboard')
      }
    } else {
      for (const ruta of ['/estadisticas','/reportes','/historial']) {
        await page.goto(app + ruta)
        await page.waitForURL('**/dashboard')
      }
      assert.equal(await page.locator('.category-donut, .category-chart').count(),0)
      await page.getByRole('button',{name:'Descargar PDF'}).waitFor()
      await page.getByRole('button',{name:'Enviar al correo'}).waitFor()
      const barras = page.locator('.resumen-chart button[data-mes]')
      await barras.first().waitFor()
      assert.equal(await barras.count(),12)
      const meses = await barras.evaluateAll(items => items.map(item => item.dataset.mes))
      const { recibos: datos, pagos } = await page.evaluate(async () => {
        const { cliente } = await import('/src/auth/cliente.js')
        const recibos = await cliente.from('recibos').select('id,empresa,tipo,fecha_limite,monto,estado').is('cancelado_en',null).order('id')
        const pagos = await cliente.from('pagos').select('recibo_id,monto,anulado_en').is('anulado_en',null)
        if (recibos.error || pagos.error) throw Error((recibos.error || pagos.error).message)
        return { recibos: recibos.data, pagos: pagos.data }
      })
      const dinero = n => 'S/' + Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
      for (const [i, mes] of meses.entries()) {
        const filas = datos.filter(r => r.fecha_limite?.startsWith(mes))
        const pendientes = filas.filter(r => r.estado !== 'Pagado')
        const centimos = filas.reduce((a,r) => a + Math.round(Number(r.monto)*100),0)
        if (i % 2) await page.locator('.month-select select').selectOption(mes)
        else {
          await barras.nth(i).click()
          await page.getByRole('heading',{name:/^Pagos por entidad/}).waitFor()
          const entidades = new Map()
          for (const r of filas.filter(r => r.estado === 'Pagado')) {
            const pago = pagos.find(p => p.recibo_id === r.id)
            entidades.set(r.empresa, (entidades.get(r.empresa) ?? 0) + Math.round(Number(pago?.monto ?? r.monto)*100))
          }
          const columnas = page.locator('.resumen-chart .chart-col')
          if (!entidades.size) assert.equal(await page.getByText('No hay pagos registrados en este mes.').count(),1)
          else {
            const etiquetas = (await columnas.evaluateAll(cs => cs.map(c => c.getAttribute('aria-label')))).map(t => t.replace(/\s/g,''))
            assert.deepEqual(etiquetas.sort(), [...entidades].map(([empresa, c]) => `${empresa}:${dinero(c/100)}`.replace(/\s/g,'')).sort(), `Pagos por entidad incorrectos en ${mes}`)
          }
          await page.getByRole('button',{name:'Volver'}).click()
          await barras.first().waitFor()
        }
        assert.equal(await page.locator('.month-select select').inputValue(), mes)
        assert.equal(await barras.nth(i).getAttribute('aria-pressed'),'true')
        const barraTexto = (await barras.nth(i).getAttribute('aria-label')).replace(/\s/g,'')
        assert.ok(barraTexto.includes(dinero(centimos/100)), `Barra incorrecta de ${mes}`)
        const texto = (await page.locator('.month-breakdown').innerText()).replace(/\s/g,'')
        assert.ok(texto.includes(dinero(centimos/100)), `Total incorrecto de ${mes}`)
        assert.equal(await page.locator('.list-panel .debt-row').count(), Math.min(8,pendientes.length))
        assert.ok((await page.locator('#resumen-reporte-titulo').innerText()).toLowerCase().includes(new Intl.DateTimeFormat('es-PE',{month:'long',timeZone:'UTC'}).format(new Date(mes + '-01T12:00:00Z')).toLowerCase()))
        if (!filas.length) assert.equal(await page.getByText('No hay obligaciones con vencimiento en este mes.').count(),1)
        else if (!pendientes.length) assert.equal(await page.getByText('Todas las obligaciones de este mes están pagadas.').count(),1)
      }
      const mesPendiente = meses.find(m => datos.some(r => r.fecha_limite?.startsWith(m) && r.estado !== 'Pagado'))
      if (mesPendiente) {
        await page.locator('.month-select select').selectOption(mesPendiente)
        const enlace = page.locator('.list-panel .debt-row').first()
        const destino = await enlace.getAttribute('href')
        assert.ok(destino.startsWith('/recibos/'))
        await enlace.click()
        await page.waitForURL('**' + destino)
        await page.goto(app + '/dashboard')
        await barras.first().waitFor()
      }
      const descarga = page.waitForEvent('download')
      await page.getByRole('button',{name:'Descargar PDF'}).click()
      assert.match((await descarga).suggestedFilename(), /^reporte-pagos-castillo-\d{4}-\d{2}\.pdf$/)
      console.log(`Gerente: 12 meses comprobados contra ${datos.length} registros locales; vacíos=${meses.filter(m => !datos.some(r=>r.fecha_limite?.startsWith(m))).length}, pagados=${meses.filter(m => datos.some(r=>r.fecha_limite?.startsWith(m)) && !datos.some(r=>r.fecha_limite?.startsWith(m) && r.estado !== 'Pagado')).length}`)
    }
    await context.close()
  }
  console.log('Ambos roles, navegación, permisos y selección mensual verificados.')
} finally { await browser.close() }
