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
    assert.deepEqual(labels.map(x => x.trim()), rol === 'gerente' ? ['Obligaciones','Resumen','Préstamos','Reportes','Medios de pago','Proveedores','Configuración','Historial'] : ['Obligaciones','Resumen','Préstamos','Proveedores','Medios de pago','Configuración'])
    await nav.getByRole('link',{name:'Resumen'}).click()
    await page.getByRole('heading',{name: rol === 'gerente' ? 'Resumen financiero' : 'Resumen operativo'}).waitFor()
    if (rol === 'asistente') {
      assert.equal(await page.getByRole('heading',{name:'Evolución de obligaciones'}).count(),0)
      await page.goto(`${app}/estadisticas`)
      await page.waitForURL('**/deudas')
      await page.goto(`${app}/reportes`)
      await page.waitForURL('**/deudas')
    } else {
      await page.goto(`${app}/estadisticas`)
      await page.waitForURL('**/dashboard')
      const barras = page.locator('.bar-chart button[data-mes]')
      await barras.first().waitFor()
      assert.equal(await barras.count(),12)
      const meses = await barras.evaluateAll(items => items.map(item => item.dataset.mes))
      const datos = await page.evaluate(async () => {
        const { cliente } = await import('/src/auth/cliente.js')
        const {data,error} = await cliente.from('recibos').select('id,empresa,tipo,fecha_limite,monto,estado').is('cancelado_en',null).order('id')
        if (error) throw Error(error.message)
        return data
      })
      const dinero = n => 'S/' + Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})
      for (const [i, mes] of meses.entries()) {
        await (i % 2 ? page.locator('.month-select select').selectOption(mes) : barras.nth(i).click())
        assert.equal(await page.locator('.month-select select').inputValue(), mes)
        assert.equal(await barras.nth(i).getAttribute('aria-pressed'),'true')
        const filas = datos.filter(r => r.fecha_limite?.startsWith(mes))
        const pendientes = filas.filter(r => r.estado !== 'Pagado')
        const centimos = filas.reduce((a,r) => a + Math.round(Number(r.monto)*100),0)
        const texto = (await page.locator('.month-breakdown').innerText()).replace(/\s/g,'')
        assert.ok(texto.includes(dinero(centimos/100)), `Total incorrecto de ${mes}`)
        assert.equal(await page.locator('.list-panel .debt-row').count(), Math.min(8,pendientes.length))
        if (centimos > 0) {
          for (const tipo of [...new Set(filas.map(r => r.tipo))]) {
            const categoriaC = filas.filter(r => r.tipo === tipo).reduce((a,r) => a + Math.round(Number(r.monto)*100),0)
            const filaCategoria = page.locator('.analytics-categories .category-row').filter({hasText:tipo})
            const categoriaTexto = (await filaCategoria.innerText()).replace(/\s/g,'')
            assert.ok(categoriaTexto.includes(dinero(categoriaC/100)), `Importe incorrecto de ${tipo} en ${mes}`)
            assert.ok(categoriaTexto.includes((categoriaC / centimos * 100).toFixed(1) + '%'), `Porcentaje incorrecto de ${tipo} en ${mes}`)
          }
        }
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
      const elegido=meses[0]
      await barras.first().click()
      await page.locator('.list-panel a[href^="/reportes?"]').click()
      await page.waitForURL(`**/reportes?mes=${elegido}`)
      await page.getByRole('heading',{name:'Reportes mensuales'}).waitFor()
      const nombreMes = new Intl.DateTimeFormat('es-PE',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(elegido + '-01T12:00:00Z')).replace(' de ', ' ')
      assert.equal((await page.locator('.month-picker-trigger').innerText()).toLowerCase(), nombreMes.toLowerCase())
      console.log(`Gerente: 12 meses comprobados contra ${datos.length} registros locales; vacíos=${meses.filter(m => !datos.some(r=>r.fecha_limite?.startsWith(m))).length}, pagados=${meses.filter(m => datos.some(r=>r.fecha_limite?.startsWith(m)) && !datos.some(r=>r.fecha_limite?.startsWith(m) && r.estado !== 'Pagado')).length}`)
    }
    await context.close()
  }
  console.log('Ambos roles, navegación, permisos y selección mensual verificados.')
} finally { await browser.close() }
