// Interfaz real con datos y proveedor sintéticos; bloquea toda red externa.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const origin = 'http://127.0.0.1:5179'
const browser = await chromium.launch({ headless: true, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}) })
try {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    for (const tema of ['light', 'dark']) {
      const context = await browser.newContext({ viewport, serviceWorkers: 'block' })
      await context.addInitScript((t) => { localStorage.setItem('pc.theme', t); window.testPush = { estado: 'inactivo', fallo: false, preferencia: true } }, tema)
      await context.route('**/*', async route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        let body
        if (url.pathname === '/__push_ui') body = `<div id="root"></div><script type="module">import RefreshRuntime from '/@react-refresh';RefreshRuntime.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>type=>type;window.__vite_plugin_react_preamble_installed__=true</script><script type="module" src="/e2e/push-ui-harness.jsx"></script>`
        if (url.pathname === '/src/context/AuthContext.jsx') body = `export const useAuth=()=>({perfil:'gerente'})`
        if (url.pathname === '/src/data/useDatos.js') body = `export function useDatos(){return {recibos:[],preferencias:{notificaciones:window.testPush.preferencia}}}`
        if (url.pathname === '/src/data/datosReales.js') body = `export const operaciones={guardarPreferencias:async p=>{window.testPush.preferencia=p.notificaciones;window.dispatchEvent(new Event('prefs'))}};export const refrescarDatos=async()=>{}`
        if (url.pathname === '/src/utils/push.js') body = `export const consultarEstado=async()=>({estado:window.testPush.estado});export const activarAvisos=async()=>{if(window.testPush.fallo)throw new Error(window.testPush.fallo);window.testPush.estado='activo'};export const desactivarAvisos=async()=>{window.testPush.estado='inactivo'}`
        if (body) return route.fulfill({ status: 200, contentType: url.pathname === '/__push_ui' ? 'text/html' : 'text/javascript', body })
        return route.continue()
      })
      const page = await context.newPage()
      page.setDefaultTimeout(5000)
      page.on('pageerror', e => console.error('Error de interfaz:', e.message))
      await page.goto(`${origin}/__push_ui`)
      await page.getByRole('button', { name: /Notificaciones Avisos de vencimiento/ }).click()
      await page.getByText('Al activar este dispositivo', { exact: false }).waitFor()
      assert.equal(await page.locator('html').getAttribute('data-theme'), tema)
      await page.getByRole('button', { name: 'Activar', exact: true }).click()
      await page.getByText('Activación confirmada por el servicio de avisos.').waitFor()
      await page.getByText('Este dispositivo recibe los avisos.').waitFor()
      await page.getByRole('button', { name: 'Desactivar', exact: true }).click()
      await page.getByText('Avisos desactivados en este dispositivo.').waitFor()
      await page.evaluate(() => { window.testPush.fallo = 'El servicio de avisos no aceptó el envío a este dispositivo. Vuelve a intentarlo.' })
      await page.getByRole('button', { name: 'Activar', exact: true }).click()
      await page.getByRole('alert').getByText('El servicio de avisos no aceptó el envío a este dispositivo. Vuelve a intentarlo.').waitFor()
      await page.evaluate(() => { window.testPush.fallo = 'No se pudo confirmar el aviso de vencimiento. Vuelve a intentarlo más tarde.' })
      await page.getByRole('button', { name: 'Activar', exact: true }).click()
      await page.getByRole('alert').getByText('No se pudo confirmar el aviso de vencimiento. Vuelve a intentarlo más tarde.').waitFor()
      await page.evaluate(() => { window.testPush.estado = 'pendiente'; document.dispatchEvent(new Event('visibilitychange')) })
      await page.getByText('Activación pendiente de confirmación. Comprueba el estado más tarde.').waitFor()
      await page.evaluate(() => { window.testPush.estado = 'desconocido'; document.dispatchEvent(new Event('visibilitychange')) })
      await page.getByText('No pudimos consultar el estado. Revisa tu conexión.').waitFor()
      await page.getByRole('switch', { name: 'Avisos de vencimiento' }).focus()
      await page.keyboard.press('Space')
      await page.getByText('Preferencias guardadas.').waitFor()
      assert.equal(await page.evaluate(() => window.testPush.preferencia), false)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sin desbordamiento horizontal')
      await context.close()
    }
  }
  console.log('Interfaz aislada: escritorio/móvil, claro/oscuro, activación, error, pendiente y preferencia')
} finally { await browser.close() }
