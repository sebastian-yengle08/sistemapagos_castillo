import test from 'node:test'
import assert from 'node:assert/strict'
import { validarPago, crearMercadoPago } from './mercadopago-directo.js'

const transaccion = { payment_id: '123', collector_esperado: '456', monto: '5.00', moneda: 'PEN', referencia_externa: 'ref', entorno:'sandbox' }
const pago = { id: 123, collector_id: 456, transaction_amount: 5, currency_id: 'PEN', external_reference: 'ref', live_mode: false, status: 'approved', status_detail: 'accredited', captured: true }

test('la confirmación exige todos los datos definitivos del proveedor', () => {
  assert.equal(validarPago(transaccion, pago), true)
  for (const cambio of [{id:124},{collector_id:457},{transaction_amount:6},{currency_id:'USD'},{external_reference:'otra'},{live_mode:true},{status:'pending'},{status_detail:'other'},{captured:false}]) {
    assert.equal(validarPago(transaccion, {...pago,...cambio}), false)
  }
})

test('una búsqueda vacía no devuelve una transacción inexistente como certeza', async () => {
  const mp = crearMercadoPago({ accessToken: 'TEST-abc', fetchFn: async () => new Response(JSON.stringify({results:[],paging:{total:0}})) })
  assert.equal(await mp.buscar('ref'), null)
})

test('la evidencia productiva exige live_mode verdadero y entorno persistido explícito', () => {
  const t = {...transaccion, entorno: 'produccion'}
  assert.equal(validarPago(t, {...pago, live_mode:true}), true)
  assert.equal(validarPago(t, pago), false)
  assert.equal(validarPago({...t, entorno:'desconocido'}, {...pago, live_mode:true}), false)
})

test('diagnóstico diferencia credencial válida de collector distinto sin exponer la credencial', async () => {
  const mp=crearMercadoPago({accessToken:'TEST-falso',fetchFn:async()=>new Response(JSON.stringify({id:789,site_id:'MPE'}))})
  const identidad=await mp.identidad()
  assert.deepEqual(identidad,{id:'789',site_id:'MPE'})
  assert.equal(await mp.cuenta('456'),false)
})

test('errores HTTP producen diagnósticos seguros sin revelar datos del proveedor', async () => {
  for (const [status, clasificacion] of [[400,'validacion'],[401,'autenticacion'],[403,'autenticacion'],[422,'validacion'],[429,'limite'],[500,'proveedor']]) {
    const logs=[]
    const mp=crearMercadoPago({accessToken:'TEST-secreto', registrarDiagnostico: d=>logs.push(d), fetchFn:async()=>new Response(JSON.stringify({error:'bad_request',message:'correo@ejemplo.com TEST-secreto',cause:[{code:205,description:'token-secreto'}, {code:'token-secreto'}]}),{status,headers:{'x-request-id':'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'}})})
    await assert.rejects(()=>mp.crear({token:'token-secreto'},'key'),/error_proveedor/)
    assert.equal(logs.length,1)
    const {solicitud,...diagnostico}=logs[0]
    assert.deepEqual(diagnostico,{etapa:'respuesta_http',operacion:'reserva',clasificacion,http:status,codigo_mp:'bad_request',causas:[205],request_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'})
    assert.equal(solicitud.transaction_amount, null)
    assert.doesNotMatch(JSON.stringify(logs),/secreto|correo@/)
  }
})

test('timeout, comunicación y respuesta inválida se distinguen sin mensajes arbitrarios', async () => {
  for (const [fetchFn,clasificacion] of [[async()=>{throw Object.assign(new Error('secreto'),{name:'TimeoutError'})},'timeout'],[async()=>{throw Error('secreto')},'comunicacion'],[async()=>new Response('secreto'),'respuesta_invalida']]) {
    const logs=[]
    const mp=crearMercadoPago({accessToken:'TEST-secreto',fetchFn,registrarDiagnostico:d=>logs.push(d)})
    await assert.rejects(()=>mp.crear({},'key'))
    assert.equal(logs[0].clasificacion,clasificacion)
    assert.equal(logs[0].operacion,'reserva')
    assert.doesNotMatch(JSON.stringify(logs),/secreto/)
  }
})

test('diagnóstico distingue pago inmediato sin registrar datos de tarjeta', async () => {
  const registros=[]
  const mp=crearMercadoPago({accessToken:'TEST-falso',registrarDiagnostico:d=>registros.push(d),fetchFn:async()=>new Response(JSON.stringify({error:'bad_request',cause:[{code:2072}]}),{status:400})})
  await assert.rejects(()=>mp.crear({capture:true,token:'secreto'},'clave'))
  assert.equal(registros[0].operacion,'pago_inmediato')
  assert.ok(!JSON.stringify(registros).includes('secreto'))
})

test('diagnóstico describe únicamente valores seguros del JSON efectivamente enviado', async () => {
  const logs=[]
  let enviado
  const mp=crearMercadoPago({accessToken:'TEST-falso',entorno:'sandbox',registrarDiagnostico:d=>logs.push(d),fetchFn:async(_url,opciones)=>{
    enviado=JSON.parse(opciones.body)
    return new Response(JSON.stringify({error:'bad_request',cause:[{code:2072}]}),{status:400,headers:{'x-request-id':'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'}})
  }})
  const body={toJSON:()=>({transaction_amount:1,payment_method_id:'visa',installments:1,issuer_id:'123',capture:true,token:'token-secreto',payer:{email:'correo@ejemplo.com'}})}
  await assert.rejects(()=>mp.crear(body,'clave'),/error_proveedor/)
  assert.deepEqual(logs[0].solicitud,{transaction_amount:enviado.transaction_amount,transaction_amount_tipo:'number',payment_method_id:'visa',installments:1,issuer_id:'123',capture:true,moneda_esperada:'PEN',entorno:'sandbox'})
  assert.equal(logs[0].http,400)
  assert.equal(logs[0].codigo_mp,'bad_request')
  assert.deepEqual(logs[0].causas,[2072])
  assert.doesNotMatch(JSON.stringify(logs),/token-secreto|correo@/)
})

test('diagnóstico rechaza valores hostiles sin registrar datos personales ni texto arbitrario', async () => {
  const logs=[]
  const mp=crearMercadoPago({accessToken:'TEST-secreto',registrarDiagnostico:d=>logs.push(d),fetchFn:async()=>new Response(JSON.stringify({error:'correo@ejemplo.com',cause:[{code:'token-secreto',description:'4111111111111111'}]}),{status:400,headers:{'x-request-id':'correo@ejemplo.com'}})})
  await assert.rejects(()=>mp.crear({transaction_amount:'4111111111111111',payment_method_id:'token_secreto',installments:'12345678',issuer_id:'12345678',capture:'correo@ejemplo.com',token:'token-secreto',payer:{identification:{number:'12345678'}}},'key'))
  assert.deepEqual(logs[0].solicitud,{transaction_amount:null,transaction_amount_tipo:'string',payment_method_id:null,installments:null,issuer_id:null,capture:null,moneda_esperada:'PEN',entorno:'sandbox'})
  assert.doesNotMatch(JSON.stringify(logs),/secreto|correo@|4111111111111111|12345678/)
})
