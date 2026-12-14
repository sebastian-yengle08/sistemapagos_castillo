// Solo instancia aislada 342a. Nunca acepta URL o credenciales remotas.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { crearOperaciones } from '../src/data/operaciones.js'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const cli = process.env.SUPABASE_CLI_AISLADO
if (!cli) throw new Error('Falta la CLI local')
const salida = spawnSync(cli, ['status','--workdir','node_modules/.isolated-342a','-o','json'], {encoding:'utf8',windowsHide:true})
if (salida.status !== 0) throw new Error('No se pudo consultar la instancia aislada')
const cfg = JSON.parse(salida.stdout)
if (cfg.API_URL !== 'http://127.0.0.1:56621' || !cfg.ANON_KEY || !cfg.SERVICE_ROLE_KEY) throw new Error('Destino aislado incorrecto')
const opts = { auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false} }
const crear = key => createClient(cfg.API_URL,key,opts)
const admin = crear(cfg.SERVICE_ROLE_KEY), gerente = crear(cfg.ANON_KEY), asistente = crear(cfg.ANON_KEY)
const password = randomBytes(24).toString('base64url'), sufijo = randomUUID().slice(0,8)
for (const [rol, client] of [['gerente',gerente],['asistente',asistente]]) {
  const email = `${rol}-${sufijo}@example.test`
  const creado = await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{rol}})
  if (creado.error) throw creado.error
  const login = await client.auth.signInWithPassword({email,password})
  if (login.error) throw login.error
}
const a = crearOperaciones(asistente), g = crearOperaciones(gerente)
const heredado = await admin.from('proveedores').insert({nombre:`Heredado ${sufijo}`,destino:'Cuenta bancaria',referencia:'REFERENCIA_SENSIBLE_SINTETICA'}).select('id').single()
assert.ifError(heredado.error)
const proveedor = await a.guardarProveedor({nombre:`Proveedor Sintetico ${sufijo}`,destino:'Cuenta bancaria',documento:'12345678',correo:'contacto@example.test',telefono:'987654321'})
await a.guardarProveedor({id:proveedor.id,correo:'actualizado@example.test'})
const leido = (await g.leer()).proveedores.find(p => p.id === proveedor.id)
assert.deepEqual([leido.documento,leido.correo,leido.telefono],['12345678','actualizado@example.test','987654321'])
await assert.rejects(g.guardarProveedor({id:proveedor.id,nombre:'Cambio gerente'}))
const fecha = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima'}).format(new Date())
const datos = {tipo:'Proveedor',empresa:leido.nombre,codigo:`TEST-${sufijo}`,fechaLimite:fecha,monto:10,proveedorId:proveedor.id}
const recibo = await a.crear(datos)
await a.guardarProveedor({id:proveedor.id,activo:false})
await assert.rejects(a.crear({...datos,codigo:`OTRO-${sufijo}`}))
const editado = await a.editar(recibo.id,recibo.version,{...datos,monto:11})
assert.equal(editado.proveedor_id,proveedor.id)
const path = await a.subir(new Blob(['%PDF-1.4\nsynthetic'],{type:'application/pdf'}))
await a.registrar(recibo.id,{fecha,medio:'Efectivo',fotoPath:path,fotoHash:null})
assert.equal((await a.leer()).recibos.find(r=>r.id===recibo.id).estado,'Pagado')
await a.guardarProveedor({id:proveedor.id,activo:true})
assert.equal((await g.leer()).proveedores.find(p=>p.id===proveedor.id).activo,true)
await assert.rejects(a.guardarMedio({alias:'Tarjeta no permitida',tipo:'tarjeta',marca:'Visa',ultimos4:'1234'}))
const medio = await g.guardarMedio({alias:'Visa Sintetica',tipo:'tarjeta',marca:'Visa',ultimos4:'1234'})
await assert.rejects(a.guardarMedio({id:medio.id,estado:'inactivo'}))
await assert.rejects(a.seleccionarMedio(medio.id))
await g.guardarMedio({id:medio.id,estado:'inactivo'})
await g.guardarMedio({id:medio.id,estado:'activo'})
await g.seleccionarMedio(medio.id)
assert.equal((await g.leer()).medios.find(m=>m.id===medio.id).predeterminado,true)
for (const cliente of [gerente,asistente]) {
  assert.ok((await cliente.from('proveedores').select('referencia')).error)
  assert.ok((await cliente.from('historial').select('detalle')).error)
}
const historial = await gerente.rpc('historial_seguro')
assert.ifError(historial.error)
assert.ok(historial.data.some(h=>h.entidad==='proveedores'))
assert.doesNotMatch(JSON.stringify(historial.data), /REFERENCIA_SENSIBLE_SINTETICA/)
assert.ok((await asistente.rpc('historial_seguro')).error)
console.log('Persistencia y permisos: Supabase Auth, PostgREST y Storage locales aprobados')

process.env.VITE_SUPABASE_URL = cfg.API_URL
process.env.VITE_SUPABASE_ANON_KEY = cfg.ANON_KEY
const servidor = await createServer({server:{host:'127.0.0.1',port:0}})
await servidor.listen()
const app = `http://127.0.0.1:${servidor.httpServer.address().port}`
const browser = await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})
const carpeta = 'evidencias/etapa-3.4.C.2.A'
await mkdir(carpeta,{recursive:true})
try {
  for (const [rol,cliente] of [['gerente',gerente],['asistente',asistente]]) for (const [vista,viewport] of [['escritorio',{width:1440,height:900}],['movil',{width:390,height:844}]]) for (const tema of ['claro','oscuro']) {
    const context = await browser.newContext({viewport,timezoneId:'America/Lima',serviceWorkers:'block'})
    await context.route('**/*', route => [app,cfg.API_URL].includes(new URL(route.request().url()).origin) ? route.continue() : route.abort())
    const page = await context.newPage(), errores=[]
    async function captura(nombre) {
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${rol}/${vista}/${tema}/${nombre}: desbordamiento`)
      await page.screenshot({animations:'disabled',path:`${carpeta}/${rol}-${vista}-${tema}-${nombre}.png`})
    }
    page.on('pageerror', error=>errores.push(error.message))
    page.on('console', msg=>{if(msg.type()==='error') errores.push(msg.text())})
    await page.goto(app)
    await page.evaluate(t=>localStorage.setItem('pc.theme',t),tema==='oscuro'?'dark':'light')
    await page.reload()
    await page.locator('input[type=email]').fill(cliente === gerente ? `gerente-${sufijo}@example.test` : `asistente-${sufijo}@example.test`)
    await page.locator('input[type=password]').fill(password)
    await page.locator('form').evaluate(f=>f.requestSubmit())
    await page.waitForURL('**/deudas')
    await page.goto(app+'/proveedores')
    await page.getByRole('button',{name:leido.nombre}).waitFor()
    await captura('directorio')
    await page.getByRole('button',{name:leido.nombre}).click()
    await captura('ficha')
    if (rol==='asistente') {
      await page.getByRole('button',{name:'Desactivar',exact:true}).click()
      await page.getByRole('button',{name:'Reactivar',exact:true}).waitFor()
      await captura('inactivo')
      await page.getByRole('button',{name:'Reactivar',exact:true}).click()
      await page.getByRole('button',{name:'Desactivar',exact:true}).waitFor()
      await page.getByRole('button',{name:'Editar',exact:true}).click()
      await captura('editar')
      await page.keyboard.press('Escape')
      await page.goto(app+'/recibos/nuevo')
      await page.getByRole('radio',{name:'Proveedor',exact:true}).click()
      await captura('selector')
      await page.goto(app+'/proveedores')
      await page.getByRole('button',{name:'Nuevo proveedor'}).click()
      await captura('alta')
    }
    await page.goto(app+'/metodos')
    await page.getByText('Medios registrados').waitFor()
    await captura('medios')
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${rol}/${vista}/${tema}: desbordamiento`)
    assert.deepEqual(errores,[],`${rol}/${vista}/${tema}: errores de consola`)
    await context.close()
  }
  console.log(`Revisión Chromium real: capturas en ${carpeta}`)
} finally { await browser.close(); await servidor.close() }
