// Pruebas reales y exclusivamente locales. No escribe credenciales ni sesiones.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'

const app = 'http://127.0.0.1:5173'
const supabase = 'http://127.0.0.1:55321'
const env = leerVariables('.env.local')
const cuentas = leerVariables('.env.test.local')
assert.equal(env.VITE_SUPABASE_URL, supabase, 'Supabase debe ser exclusivamente local')
for (const rol of ['gerente', 'asistente']) validarCuenta(cuentas[`${rol.toUpperCase()}_EMAIL`], cuentas.CLAVE_SINTETICA, rol)

const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) })
const context = await browser.newContext({ serviceWorkers: 'block' })
// Interceptar toda solicitud, incluidas redirecciones, evita que una configuración equivocada contacte producción.
await context.route('**/*', route => {
  const url = new URL(route.request().url())
  return [app, supabase].includes(url.origin) ? route.continue() : route.abort()
})

async function pagina() {
  const page = await context.newPage()
  await page.addInitScript(() => {
    window.__observaciones = []
    const registrar = (forzar = false) => {
      const valor = { ruta: location.pathname, protegido: Boolean(document.querySelector('.app-shell')), dashboard: Boolean(document.querySelector('.dashboard')) }
      const ultimo = window.__observaciones.at(-1)
      if (forzar === true || !ultimo || JSON.stringify(ultimo) !== JSON.stringify(valor)) window.__observaciones.push(valor)
    }
    new MutationObserver(registrar).observe(document, { subtree: true, childList: true, attributes: true })
    for (const nombre of ['pushState', 'replaceState']) {
      const original = history[nombre]
      history[nombre] = function (...args) { const resultado = original.apply(this, args); registrar(true); return resultado }
    }
    addEventListener('popstate', registrar)
  })
  return page
}

async function abrir(page, ruta = '/dashboard') {
  await page.goto(app + ruta)
  const config = await page.evaluate(async () => (await import('/src/auth/cliente.js')).config)
  assert.equal(config.url, supabase, 'El servidor Vite no apunta al Supabase local')
  await page.locator('input[type=password]').waitFor()
}
async function ingresar(page, rol) {
  await page.locator('input[type=email]').fill(cuentas[`${rol.toUpperCase()}_EMAIL`])
  await page.locator('input[type=password]').fill(cuentas.CLAVE_SINTETICA)
  await page.locator('form').evaluate(form => form.requestSubmit())
}
async function deudas(page) {
  await page.waitForURL(app + '/deudas')
  await page.getByRole('navigation', { name: 'Navegación principal' }).locator('a[href="/deudas"][aria-current="page"]').waitFor()
  assert.equal(await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Obligaciones' }).getAttribute('aria-current'), 'page')
}
async function cerrar(page) {
  await page.getByRole('navigation', { name: 'Navegación principal' }).locator('..').getByRole('button', { name: 'Cerrar sesión' }).click()
  await page.locator('input[type=password]').waitFor()
}
async function observaciones(page) {
  const obs = await page.evaluate(() => window.__observaciones)
  assert.ok(!obs.some(o => o.dashboard), `Se mostró Dashboard durante ingreso: ${JSON.stringify(obs)}`)
  assert.ok(obs.length < 100, `Posible bucle de navegación: ${JSON.stringify(obs)}`)
}

// Retener la respuesta real permite inspeccionar el estado antes de liberar Auth o rol, sin modificar producción.
async function conRespuestaRetenida(page, patron, accion, inspeccionar) {
  let liberar, notificar
  const espera = new Promise(resolve => { liberar = resolve })
  const recibido = new Promise(resolve => { notificar = resolve })
  const handler = async route => {
    const respuesta = await route.fetch()
    notificar()
    await espera
    await route.fulfill({ response: respuesta })
  }
  await page.route(`${supabase}${patron}`, handler, { times: 1 })
  let timeout
  try {
    await accion()
    await Promise.race([recibido, new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error(`No se interceptó ${patron}`)), 15000) })])
    await inspeccionar()
  } finally { clearTimeout(timeout); liberar() }
}
async function sinContenidoProtegido(page) {
  assert.equal(await page.locator('.app-shell').count(), 0, 'Se mostró contenido protegido antes de validar acceso')
}

try {
  for (const rol of ['gerente', 'asistente']) {
    const page = await pagina()
    for (let i = 0; i < 5; i++) {
      await abrir(page)
      if (i === 0) {
        await conRespuestaRetenida(page, '/auth/v1/token?grant_type=password', () => ingresar(page, rol), () => sinContenidoProtegido(page))
      } else if (i === 1) {
        await conRespuestaRetenida(page, '/rest/v1/rpc/rol_actual', () => ingresar(page, rol), () => sinContenidoProtegido(page))
      } else await ingresar(page, rol)
      await deudas(page)
      await observaciones(page)
      if (i === 0) {
        await page.goto(app + '/')
        await deudas(page)
        await page.getByRole('navigation', { name: 'Navegación principal' }).getByRole('link', { name: 'Resumen' }).click()
        await page.waitForURL(app + '/dashboard')
        await page.locator('.dashboard h1').waitFor()
        // Recuperación de sesión: no se permite render protegido mientras getUser está retenido.
        await conRespuestaRetenida(page, '/auth/v1/user', () => page.reload({ waitUntil: 'commit' }), () => sinContenidoProtegido(page))
        await page.locator('.dashboard h1').waitFor()
        assert.equal(new URL(page.url()).pathname, '/dashboard')
        await conRespuestaRetenida(page, '/rest/v1/rpc/rol_actual', () => page.reload({ waitUntil: 'commit' }), () => sinContenidoProtegido(page))
        await page.locator('.dashboard h1').waitFor()
        assert.equal(new URL(page.url()).pathname, '/dashboard')
        if (rol === 'asistente') { await page.goto(app + '/estadisticas'); await deudas(page) }
      }
      await cerrar(page)
    }
    await page.close()
    console.log(`${rol}: 5 ingresos/cierres, latencia de Auth y rol, recuperación, raíz y Dashboard aprobados`)
  }
} finally { await browser.close() }
