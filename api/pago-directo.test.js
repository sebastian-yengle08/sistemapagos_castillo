import test from 'node:test'
import assert from 'node:assert/strict'
import { crearManejador } from './pago-directo.js'

function respuesta() { return {headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=JSON.parse(v)}} }
test('el endpoint rechaza el importe enviado por cliente antes de ejecutar pagos', async () => {
  let ejecutado=false
  const handler=crearManejador({env:{DIRECT_PAYMENTS_ENABLED:'true',SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'},dependencias:{verificar:async()=>({ok:true,rol:'gerente',usuarioId:'u'}),servicio:()=>({reservar:async()=>{ejecutado=true}})}})
  const res=respuesta()
  await handler({method:'POST',headers:{authorization:'Bearer sesion'},body:{accion:'reservar',reciboId:'r1',importe:1}},res)
  assert.equal(res.statusCode,400)
  assert.equal(ejecutado,false)
})
test('el endpoint no opera con Supabase remoto',async()=>{
  const handler=crearManejador({env:{SUPABASE_URL:'https://remoto.example',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'},dependencias:{verificar:async()=>({ok:true,rol:'gerente',usuarioId:'u'})}})
  const res=respuesta()
  await handler({method:'POST',headers:{authorization:'Bearer sesion'},body:{}},res)
  assert.equal(res.statusCode,503)
})

test('una categoría no admitida responde 409 y no inicia ni captura pagos', async () => {
  const proveedor='11111111-1111-4111-8111-111111111111'
  const env={DIRECT_PAYMENTS_ENABLED:'true',SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:proveedor,MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
  let llamadas=0
  const rechazar=async()=>{const e=new Error('error_base'); e.codigo='categoria_no_admitida'; throw e}
  const repo={categoria:async()=> 'Servicio',reservar:rechazar,iniciar:rechazar,leer:async()=>({recibo_id:'r1',proveedor_id:proveedor,collector_esperado:'456',entorno:'sandbox'})}
  const mp={cuenta:async()=>{llamadas++;return true},crear:async()=>{llamadas++},consultar:async()=>{llamadas++},capturar:async()=>{llamadas++},cancelar:async()=>{llamadas++}}
  const tarjeta={token:'test',installments:1,payment_method_id:'visa',payer:{email:'prueba@example.test'}}
  for (const [accion,rol,body] of [['reservar','gerente',{reciboId:'r1',tarjeta}],['capturar','asistente',{transaccionId:'22222222-2222-4222-8222-222222222222'}]]) {
    const handler=crearManejador({env,dependencias:{repo,mp,verificar:async()=>({ok:true,rol,usuarioId:'u'})}})
    const res=respuesta()
    await handler({method:'POST',headers:{authorization:'Bearer sesion'},body:{accion,...body}},res)
    assert.equal(res.statusCode,409)
    assert.equal(res.body.codigo,'categoria_no_admitida')
  }
  assert.equal(llamadas,0)
})

test('el interruptor cerrado impide reservar y capturar antes de crear servicios', async () => {
  const base={SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
  const tarjeta={token:'test',installments:1,payment_method_id:'visa',payer:{email:'prueba@example.test'}}
  for (const valor of [undefined,'false','TRUE','1','', 'true ']) for (const [accion,rol,body] of [['reservar','gerente',{reciboId:'r1',tarjeta}],['capturar','asistente',{transaccionId:'22222222-2222-4222-8222-222222222222'}]]) {
    let servicios=0
    const handler=crearManejador({env:{...base,DIRECT_PAYMENTS_ENABLED:valor},dependencias:{repo:{},verificar:async()=>({ok:true,rol,usuarioId:'u'}),servicio:()=>{servicios++;throw Error('no debe llamarse')}}})
    const res=respuesta()
    await handler({method:'POST',headers:{authorization:'Bearer sesion'},body:{accion,...body}},res)
    assert.equal(res.statusCode,503)
    assert.equal(res.body.codigo,'pagos_directos_deshabilitados')
    assert.equal(servicios,0)
  }
})

test('el interruptor cerrado permite cancelar una reserva existente', async () => {
  const env={SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
  let cancelada=false
  const handler=crearManejador({env,dependencias:{repo:{},verificar:async()=>({ok:true,rol:'gerente',usuarioId:'u'}),servicio:()=>({mutar:async()=>{cancelada=true;return {}}})}})
  const res=respuesta(); await handler({method:'POST',headers:{},body:{accion:'cancelar',transaccionId:'22222222-2222-4222-8222-222222222222'}},res)
  assert.equal(res.statusCode,200); assert.equal(cancelada,true)
})

test('producción exige origen autorizado y un límite explícito', async () => {
  const env={DIRECT_PAYMENTS_MODE:'produccion',DIRECT_PAYMENTS_ENABLED:'true',DIRECT_PAYMENTS_PRODUCTION_CONFIRMED:'true',DIRECT_PAYMENTS_CAPTURE_ENABLED:'true',DIRECT_PAYMENTS_MAX_AMOUNT_PEN:'20',DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES:'60',DIRECT_PAYMENTS_ALLOWED_ORIGINS:'https://sistemapagos-castillo.vercel.app',SUPABASE_URL:'https://base.example',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_PRODUCTION_ACCESS_TOKEN:'APP_USR-falso',VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY:'APP_USR-publica',VITE_MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_PRODUCTION_COLLECTOR_ID:'456'}
  let entradas=0
  const dependencias={repo:{},verificar:async()=>{entradas++;return {ok:true,rol:'gerente',usuarioId:'u'}}}
  const req={method:'GET',url:'/',headers:{origin:'https://sistemapagos-castillo.vercel.app'}}
  const malo=respuesta(); await crearManejador({env:{...env,DIRECT_PAYMENTS_MAX_AMOUNT_PEN:''},dependencias})({...req,method:'POST',body:{accion:'reservar',reciboId:'r1',tarjeta:{token:'test',installments:1,payment_method_id:'visa',payer:{email:'x@y.test'}}}},malo); assert.equal(malo.statusCode,503)
  const enorme=respuesta(); await crearManejador({env:{...env,DIRECT_PAYMENTS_MAX_AMOUNT_PEN:'9'.repeat(400)},dependencias})({...req,method:'POST',body:{accion:'reservar',reciboId:'r1',tarjeta:{token:'test',installments:1,payment_method_id:'visa',payer:{email:'x@y.test'}}}},enorme); assert.equal(enorme.statusCode,503)
  const origen=respuesta(); await crearManejador({env,dependencias})({...req,headers:{origin:'https://atacante.vercel.app'}},origen); assert.equal(origen.statusCode,403)
  const proveedor=respuesta(); await crearManejador({env:{...env,VITE_MP_RIOS_PROVEEDOR_ID:'22222222-2222-4222-8222-222222222222'},dependencias})(req,proveedor); assert.equal(proveedor.statusCode,503)
  assert.equal(entradas,2)
})

test('consulta y conciliación siguen disponibles con interruptor cerrado', async () => {
  const env={SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
  const t={id:'22222222-2222-4222-8222-222222222222',estado:'incierta'}
  let conciliadas=0
  const handler=crearManejador({env,dependencias:{repo:{listar:async()=>[t]},verificar:async()=>({ok:true,rol:'gerente',usuarioId:'u'}),servicio:()=>({conciliar:async()=>{conciliadas++;return t}})}})
  const lectura=respuesta(); await handler({method:'GET',url:'/',headers:{}},lectura)
  assert.equal(lectura.statusCode,200)
  const estado=respuesta(); await handler({method:'GET',url:'/?estado=1',headers:{}},estado)
  assert.deepEqual(estado.body.datos,{entorno:'sandbox',reservas_habilitadas:false,capturas_habilitadas:false})
  const res=respuesta(); await handler({method:'POST',headers:{},body:{accion:'conciliar',transaccionId:t.id}},res)
  assert.equal(res.statusCode,200); assert.equal(conciliadas,1)
})

test('el interruptor habilitado no admite credenciales productivas', async () => {
  let verificado=false
  const env={DIRECT_PAYMENTS_ENABLED:'true',SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'APP_USR-productivo',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
  const handler=crearManejador({env,dependencias:{verificar:async()=>{verificado=true}}})
  const res=respuesta(); await handler({method:'POST',headers:{},body:{}},res)
  assert.equal(res.statusCode,503); assert.equal(verificado,false)
})

test('las mutaciones conservan permisos por rol aunque el interruptor esté habilitado', async () => {
  const env={DIRECT_PAYMENTS_ENABLED:'true',SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
  for (const [accion,rol] of [['reservar','asistente'],['capturar','gerente'],['cancelar','asistente']]) {
    let servicio=0
    const handler=crearManejador({env,dependencias:{repo:{},verificar:async()=>({ok:true,rol,usuarioId:'u'}),servicio:()=>{servicio++}}})
    const res=respuesta(); await handler({method:'POST',headers:{},body:{accion}},res)
    assert.equal(res.statusCode,403); assert.equal(servicio,0)
  }
})

test('solicitud y pago inmediato exigen rol, consentimiento e interruptor independiente', async () => {
  const base={SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456',DIRECT_PAYMENTS_MAX_AMOUNT_PEN:'20'}
  const id='22222222-2222-4222-8222-222222222222'
  const tarjeta={token:'test',installments:1,payment_method_id:'visa',payer:{email:'x@y.test'}}
  let pagos=0, solicitudes=0
  const repo={solicitar:async()=>{solicitudes++;return {id}},rechazarSolicitud:async()=>({id})}
  const servicio=()=>({pagarSolicitud:async()=>{pagos++;return {id}}})
  async function ejecutar(env,rol,body) {
    const res=respuesta()
    await crearManejador({env,dependencias:{repo,servicio,verificar:async()=>({ok:true,rol,usuarioId:'u'})}})({method:'POST',headers:{},body},res)
    return res
  }
  const env={...base,IMMEDIATE_PAYMENTS_ENABLED:'true'}
  assert.equal((await ejecutar(base,'gerente',{accion:'pagar_solicitud',transaccionId:id,tarjeta,consentimiento:true})).statusCode,503)
  assert.equal((await ejecutar(env,'asistente',{accion:'pagar_solicitud',transaccionId:id,tarjeta,consentimiento:true})).statusCode,403)
  assert.equal((await ejecutar(env,'gerente',{accion:'pagar_solicitud',transaccionId:id,tarjeta})).statusCode,400)
  assert.equal((await ejecutar(env,'gerente',{accion:'solicitar',reciboId:'r1'})).statusCode,403)
  assert.equal((await ejecutar(env,'asistente',{accion:'solicitar',reciboId:'r1'})).statusCode,200)
  assert.equal((await ejecutar(env,'gerente',{accion:'pagar_solicitud',transaccionId:id,tarjeta,consentimiento:true})).statusCode,200)
  assert.equal(solicitudes,1); assert.equal(pagos,1)
})
