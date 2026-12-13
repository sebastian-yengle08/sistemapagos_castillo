import test from 'node:test'
import assert from 'node:assert/strict'
import { crearManejador } from './pago-directo.js'

function respuesta() { return {headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=JSON.parse(v)}} }
test('el endpoint rechaza el importe enviado por cliente antes de ejecutar pagos', async () => {
  let ejecutado=false
  const handler=crearManejador({env:{SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:'11111111-1111-4111-8111-111111111111',MP_RIOS_SANDBOX_COLLECTOR_ID:'456'},dependencias:{verificar:async()=>({ok:true,rol:'gerente',usuarioId:'u'}),servicio:()=>({reservar:async()=>{ejecutado=true}})}})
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
  const env={SUPABASE_URL:'http://127.0.0.1:55321',VITE_SUPABASE_ANON_KEY:'publica',SUPABASE_SERVICE_ROLE_KEY:'servicio',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-a',MP_RIOS_PROVEEDOR_ID:proveedor,MP_RIOS_SANDBOX_COLLECTOR_ID:'456'}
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
