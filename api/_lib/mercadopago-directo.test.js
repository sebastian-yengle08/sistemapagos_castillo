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
    assert.deepEqual(logs[0],{etapa:'respuesta_http',operacion:'reserva',clasificacion,http:status,codigo_mp:'bad_request',causas:[205],request_id:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'})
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
