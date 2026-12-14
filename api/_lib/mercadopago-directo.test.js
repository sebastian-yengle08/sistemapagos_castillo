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
