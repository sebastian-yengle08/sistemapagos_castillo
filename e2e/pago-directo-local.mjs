// Prueba manual focalizada: solo Supabase local real; Mercado Pago simulado en memoria.
// Ejecutar con las claves locales en variables de entorno y .env.test.local preparado.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'
import { crearManejador } from '../api/pago-directo.js'
import { crearServicioPagoDirecto } from '../src/pagoDirecto/servicio.js'
import { ejecutarOperacion } from '../src/pagoDirecto/operar.js'

const url = 'http://127.0.0.1:55321'
assert.equal(process.env.LOCAL_TEST_API_URL, url)
assert.equal(process.env.LOCAL_TEST_DB_URL, 'postgresql://127.0.0.1:55322/postgres')
const anon = process.env.LOCAL_TEST_ANON_KEY, service = process.env.LOCAL_TEST_SERVICE_KEY
assert.ok(anon && service, 'Se requieren las claves de la instancia local')
const originalFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const destino = new URL(typeof input === 'string' ? input : input.url)
  if (destino.origin !== url) throw new Error('Red externa bloqueada por la prueba')
  return originalFetch(input, init)
}
const config = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin = createClient(url, service, config)
const vars = leerVariables('.env.test.local')
const usuarios = {}
for (const rol of ['gerente','asistente']) {
  const email = vars[`${rol.toUpperCase()}_EMAIL`]
  validarCuenta(email, vars.CLAVE_SINTETICA, rol)
  const cliente = createClient(url, anon, config)
  const {data,error} = await cliente.auth.signInWithPassword({email,password:vars.CLAVE_SINTETICA})
  if (error) throw error
  usuarios[rol] = {cliente,token:data.session.access_token,id:data.user.id}
}
const tomar = ({data,error}) => { if (error) throw new Error(`${error.message} (${error.code ?? ''})`); return data }
const historico = async () => {
  const recibos = tomar(await admin.from('recibos').select('*').like('empresa','Prueba 3.4.B%').order('id'))
  assert.equal(recibos.length, 8)
  const transacciones = tomar(await admin.from('transacciones_pago').select('*').in('recibo_id',recibos.map(x=>x.id)).order('id'))
  assert.equal(transacciones.length, 8)
  return JSON.stringify({recibos,transacciones})
}
const antes = await historico()
const proveedor = randomUUID(), sufijo = randomUUID().slice(0,8)
tomar(await admin.from('proveedores').insert({id:proveedor,nombre:`Prueba integrada ${sufijo}`,destino:'Otro'}))
const fecha = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
async function recibo(tipo) {
  if (tipo === 'Préstamo') {
    const id = tomar(await usuarios.asistente.cliente.rpc('crear_prestamo',{p_entidad:`Banco prueba ${randomUUID().slice(0,8)}`,p_titular:'Prueba integrada',p_num_cuotas:1,p_monto_cuota:5,p_primera_fecha:fecha}))
    return tomar(await admin.from('recibos').select('*').eq('prestamo_id',id).single())
  }
  return tomar(await admin.from('recibos').insert({tipo,empresa:`Prueba integrada ${sufijo}`,codigo:`T-${randomUUID().slice(0,8)}`,fecha_limite:fecha,monto:5,proveedor_id:proveedor}).select().single())
}
const cuenta = {hook:null}, pagosMp = new Map(), llamadas = [], fallas = {}
const mp = {
  async cuenta() { llamadas.push('cuenta'); if (cuenta.hook) { const f=cuenta.hook; cuenta.hook=null; await f() } return true },
  async crear(body) { llamadas.push('crear'); const id=String(BigInt('8'+randomBytes(7).toString('hex').replace(/[a-f]/g,'5'))); const p={id,collector_id:'456',external_reference:body.external_reference,transaction_amount:body.transaction_amount,currency_id:'PEN',live_mode:false,status:'authorized',status_detail:'pending_capture',captured:false,date_created:new Date().toISOString(),card:{last_four_digits:'0004'}}; pagosMp.set(id,p); return {data:{...p}} },
  async consultar(id) { llamadas.push('consultar'); const p=pagosMp.get(String(id)); assert.ok(p); return {data:{...p}} },
  async capturar(id) { llamadas.push('capturar'); const p=pagosMp.get(String(id)); Object.assign(p,{status:'approved',status_detail:'accredited',captured:true,date_approved:new Date().toISOString()}); if(fallas.perderCaptura) throw Error('timeout'); return {data:{...p}} },
  async cancelar(id) { llamadas.push('cancelar'); const p=pagosMp.get(String(id)); Object.assign(p,{status:'cancelled',status_detail:'by_collector'}); return {data:{...p}} },
  async buscar(ref) { llamadas.push('buscar'); return [...pagosMp.values()].find(p=>p.external_reference===ref)?.id ?? null },
}
const env={DIRECT_PAYMENTS_ENABLED:'true',SUPABASE_URL:url,VITE_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-local',MP_RIOS_PROVEEDOR_ID:proveedor,MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
const handler=crearManejador({env,dependencias:{mp}})
const buscar = async (path,init) => {
  const res={headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=JSON.parse(v)}}
  await handler({method:init.method,url:path,headers:{authorization:init.headers.Authorization},body:init.body},res)
  return {ok:res.statusCode>=200&&res.statusCode<300,status:res.statusCode,json:async()=>res.body}
}
const sesion = rol => crearServicioPagoDirecto({obtenerToken:async()=>usuarios[rol].token,buscar})
const gerente=sesion('gerente'), asistente=sesion('asistente')
const tarjeta={token:'prueba',installments:1,payment_method_id:'visa',payer:{email:'prueba@example.test'}}
const operar=(cliente,accion,datos)=>ejecutarOperacion(cliente,{accion,...datos})
const contar=async(tabla,id)=>tomar(await admin.from(tabla).select('id').eq('recibo_id',id)).length
const pagoManual=async(id,path=null,hash=null)=>usuarios.asistente.cliente.rpc('registrar_pago',{p_recibo_id:id,p_interes:0,p_fecha:fecha,p_medio:'Visa',p_comprobante_path:path,p_comprobante_hash:hash})

try {
  const r=await recibo('Proveedor')
  const reserva=await operar(gerente,'reservar',{reciboId:r.id,tarjeta})
  assert.equal(reserva.transaccion?.fase,'autorizada')
  const captura=await operar(asistente,'capturar',{transaccionId:reserva.transaccion.id})
  assert.equal(captura.transaccion?.fase,'confirmada')
  assert.equal(tomar(await admin.from('recibos').select('estado').eq('id',r.id).single()).estado,'Pagado')
  assert.equal(await contar('pagos',r.id),1)
  console.log('Proveedor: reserva y captura; un pago exacto')

  for(const tipo of ['Servicio','Impuesto','Préstamo']) {
    const x=await recibo(tipo); const n=llamadas.length
    const rechazo=await operar(gerente,'reservar',{reciboId:x.id,tarjeta})
    assert.equal(rechazo.codigo,'categoria_no_admitida',tipo)
    assert.equal(llamadas.length,n,`sin llamadas externas ${tipo}`)
    assert.equal(await contar('transacciones_pago',x.id),0)
  }
  console.log('Servicio asociado, Impuesto y Préstamo: reservas rechazadas sin llamadas')

  for(const tipo of ['Proveedor','Servicio','Impuesto','Préstamo']) {
    const x=await recibo(tipo)
    const sin=await pagoManual(x.id); assert.equal(sin.error?.message,'comprobante_requerido')
    const archivo=`${randomUUID()}.jpg`, hash=randomBytes(32).toString('hex')
    tomar(await usuarios.asistente.cliente.storage.from('vouchers').upload(archivo,new Uint8Array([255,216,255,217]),{contentType:'image/jpeg'}))
    tomar(await pagoManual(x.id,archivo,hash))
    const pago=tomar(await admin.from('pagos').select('medio,origen,comprobante_path').eq('recibo_id',x.id).single())
    assert.deepEqual(pago,{medio:'Visa',origen:'manual',comprobante_path:archivo})
    assert.equal(await contar('transacciones_pago',x.id),0)
  }
  console.log('Voucher y Visa manual: cuatro categorías; sin voucher rechazado; cero transacciones')

  const incierto=await recibo('Proveedor')
  const aut=await operar(gerente,'reservar',{reciboId:incierto.id,tarjeta})
  fallas.perderCaptura=true
  const perdida=await operar(asistente,'capturar',{transaccionId:aut.transaccion.id})
  assert.equal(perdida.tipo,'incierto'); assert.equal(perdida.transaccion?.fase,'incierta')
  assert.equal((await pagoManual(incierto.id)).error?.message,'pago_en_proceso')
  const cambio=await admin.from('recibos').update({tipo:'Servicio'}).eq('id',incierto.id)
  assert.equal(cambio.error?.message,'pago_en_proceso')
  fallas.perderCaptura=false
  const conciliada=await operar(asistente,'conciliar',{transaccionId:aut.transaccion.id})
  assert.equal(conciliada.transaccion?.fase,'confirmada'); assert.equal(await contar('pagos',incierto.id),1)
  console.log('Incierta: bloqueo, categoría protegida y conciliación')

  const legado=await recibo('Servicio'), txid=randomUUID(), key=randomUUID(), ref=randomUUID(), paymentId=String(BigInt('9'+randomBytes(7).toString('hex').replace(/[a-f]/g,'5')))
  const evidencia={id:paymentId,collector_id:'456',external_reference:ref,transaction_amount:5,currency_id:'PEN',live_mode:false,status:'authorized',status_detail:'pending_capture',captured:false,date_created:new Date().toISOString()}
  pagosMp.set(paymentId,evidencia)
  tomar(await admin.from('transacciones_pago').insert({id:txid,recibo_id:legado.id,proveedor_id:proveedor,iniciada_por:usuarios.gerente.id,monto:5,moneda:'PEN',idempotency_key:key,pasarela:'mercadopago_directo',referencia_externa:ref,estado:'procesando',directo_fase:'autorizada',entorno:'sandbox',collector_esperado:'456',operacion_tipo:'reserva',operacion_key:key,operacion_por:usuarios.gerente.id,payment_id:paymentId,vence_en:new Date(Date.now()+86400000).toISOString()}))
  const n=llamadas.length
  assert.equal((await operar(asistente,'capturar',{transaccionId:txid})).codigo,'categoria_no_admitida')
  assert.equal(llamadas.length,n)
  assert.equal((await operar(gerente,'conciliar',{transaccionId:txid})).transaccion?.fase,'autorizada')
  const directa=await admin.rpc('directo_iniciar',{p_id:txid,p_tipo:'captura',p_actor:usuarios.asistente.id})
  assert.equal(directa.error?.message,'categoria_no_admitida')
  assert.equal((await operar(gerente,'cancelar',{transaccionId:txid})).transaccion?.fase,'cancelada')
  console.log('Autorización histórica sintética: captura bloqueada, conciliación y cancelación permitidas')

  const carrera=await recibo('Proveedor')
  cuenta.hook=async()=>{tomar(await admin.from('recibos').update({tipo:'Servicio'}).eq('id',carrera.id))}
  const ncrear=llamadas.filter(x=>x==='crear').length
  assert.equal((await operar(gerente,'reservar',{reciboId:carrera.id,tarjeta})).codigo,'categoria_no_admitida')
  assert.equal(llamadas.filter(x=>x==='crear').length,ncrear)
  assert.equal(await contar('transacciones_pago',carrera.id),0)
  console.log('Cambio entre prevalidación y RPC: reserva atómica rechazada')

  const carreraCaptura=await recibo('Proveedor')
  const autorizada=await operar(gerente,'reservar',{reciboId:carreraCaptura.id,tarjeta})
  assert.equal(autorizada.transaccion?.fase,'autorizada')
  cuenta.hook=async()=>{const cambio=await admin.from('recibos').update({tipo:'Servicio'}).eq('id',carreraCaptura.id); assert.equal(cambio.error?.message,'pago_en_proceso')}
  const capturaValida=await operar(asistente,'capturar',{transaccionId:autorizada.transaccion.id})
  assert.equal(capturaValida.transaccion?.fase,'confirmada')
  assert.equal(tomar(await admin.from('recibos').select('tipo').eq('id',carreraCaptura.id).single()).tipo,'Proveedor')
  console.log('Cambio concurrente durante captura: rechazado por bloqueo de operación abierta')

  const vista=await recibo('Servicio')
  const {chromium}=await import('playwright')
  const browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {})})
  try {
    const context=await browser.newContext({serviceWorkers:'block'})
    let mutaciones=0
    await context.route('**/*',route=>{
      const u=new URL(route.request().url())
      if (!['http://127.0.0.1:5173',url].includes(u.origin)) return route.abort()
      if (route.request().method()==='POST' && (u.pathname==='/api/pago-directo' || u.pathname.endsWith('/rpc/registrar_pago') || u.pathname.includes('/storage/v1/object/'))) mutaciones++
      return route.continue()
    })
    const page=await context.newPage()
    await page.goto('http://127.0.0.1:5173/')
    const configWeb=await page.evaluate(async()=>(await import('/src/auth/cliente.js')).config)
    assert.equal(configWeb.url,url)
    await page.locator('input[type=email]').fill(vars.ASISTENTE_EMAIL)
    await page.locator('input[type=password]').fill(vars.CLAVE_SINTETICA)
    await page.locator('form').evaluate(form=>form.requestSubmit())
    await page.waitForURL('http://127.0.0.1:5173/deudas')
    await page.goto(`http://127.0.0.1:5173/recibos/${vista.id}`)
    await page.getByRole('button',{name:'Registrar pago manual'}).click()
    await page.getByText('Visa',{exact:true}).click()
    await page.getByRole('button',{name:'Revisar pago'}).click()
    await page.getByText('Sube el comprobante.').waitFor()
    assert.equal(mutaciones,0)
    assert.equal(await contar('transacciones_pago',vista.id),0)
    assert.equal(await contar('pagos',vista.id),0)
    const png=await page.evaluate(() => {
      const canvas=document.createElement('canvas'); canvas.width=8; canvas.height=8
      const ctx=canvas.getContext('2d'); const bytes=crypto.getRandomValues(new Uint8Array(8*8*4))
      for(let i=3;i<bytes.length;i+=4) bytes[i]=255
      ctx.putImageData(new ImageData(new Uint8ClampedArray(bytes),8,8),0,0)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    await page.locator('input[type=file][accept*="application/pdf"]').setInputFiles({name:'comprobante-sintetico.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
    await page.getByRole('button',{name:'Revisar pago'}).click()
    const revision=page.getByRole('dialog',{name:'Revisar pago'})
    await revision.getByText('Revisa que el comprobante coincida',{exact:false}).waitFor()
    await revision.getByRole('img',{name:`Comprobante del pago a ${vista.empresa}`}).waitFor()
    assert.equal(mutaciones,0,'revisar no debe subir ni registrar')
    assert.equal(await contar('pagos',vista.id),0)
    await revision.getByRole('button',{name:'Confirmar pago'}).click()
    await page.getByRole('dialog',{name:'Pago registrado'}).waitFor()
    const pagoVista=tomar(await admin.from('pagos').select('medio,origen,comprobante_path').eq('recibo_id',vista.id).single())
    assert.equal(pagoVista.medio,'Visa'); assert.equal(pagoVista.origen,'manual'); assert.ok(pagoVista.comprobante_path)
    assert.equal(await contar('pagos',vista.id),1)
    assert.equal(await contar('transacciones_pago',vista.id),0)
    assert.equal(tomar(await admin.from('recibos').select('estado').eq('id',vista.id).single()).estado,'Pagado')
    console.log('Interfaz real: voucher requerido, revisión sin mutaciones y registro manual sintético confirmado')
  } finally { await browser.close() }
} finally {
  assert.equal(await historico(),antes,'las obligaciones y transacciones históricas deben permanecer idénticas')
  console.log('Histórico preservado')
}
