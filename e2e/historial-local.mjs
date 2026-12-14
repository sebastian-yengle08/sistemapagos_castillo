// Solo Supabase local real y datos sintéticos; sin acceso a orígenes externos.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { chromium } from 'playwright'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'

const url='http://127.0.0.1:55321', app='http://127.0.0.1:5173'
assert.equal(process.env.LOCAL_TEST_API_URL,url)
const key=process.env.LOCAL_TEST_ANON_KEY
assert.ok(key)
const vars=leerVariables('.env.test.local')
const config={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const asistente=createClient(url,key,config)
validarCuenta(vars.ASISTENTE_EMAIL,vars.CLAVE_SINTETICA,'asistente')
const login=await asistente.auth.signInWithPassword({email:vars.ASISTENTE_EMAIL,password:vars.CLAVE_SINTETICA})
assert.ifError(login.error)
const nombre=`Historial sintético ${randomUUID()}`
const alta=await asistente.from('proveedores').insert({nombre,destino:'Otro'}).select('id').single()
assert.ifError(alta.error)
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})
try {
  for(const rol of ['gerente','asistente']) {
    validarCuenta(vars[`${rol.toUpperCase()}_EMAIL`],vars.CLAVE_SINTETICA,rol)
    const context=await browser.newContext({serviceWorkers:'block'})
    await context.route('**/*',route=>[app,url].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
    const page=await context.newPage()
    await page.goto(app)
    await page.locator('input[type=email]').fill(vars[`${rol.toUpperCase()}_EMAIL`])
    await page.locator('input[type=password]').fill(vars.CLAVE_SINTETICA)
    await page.locator('form').evaluate(form=>form.requestSubmit())
    await page.waitForURL('**/deudas')
    await page.goto(`${app}/historial`)
    if(rol==='gerente') {
      await page.getByText(nombre,{exact:false}).waitFor()
      assert.equal(await page.getByText('Módulo pendiente').count(),0)
    } else {
      await page.waitForURL('**/deudas')
      assert.equal(await page.getByText(nombre,{exact:false}).count(),0)
    }
    await context.close()
  }
  console.log('Historial local: auditoría sintética visible al gerente y ruta restringida al asistente')
} finally { await browser.close() }
