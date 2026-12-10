import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deudasVisibles, resolverPago } from './demoRules.js'

test('el listado inicial incluye solo deudas impagas hasta el mes actual', () => {
  const deudas = [
    { id: 1, estado: 'Pendiente', fechaLimite: '2026-11-30' },
    { id: 2, estado: 'Pendiente', fechaLimite: '2026-12-20' },
    { id: 3, estado: 'Pendiente', fechaLimite: '2027-01-01' },
    { id: 4, estado: 'Pagado', fechaLimite: '2026-12-01' },
  ]
  assert.deepEqual(deudasVisibles(deudas, '2026-12-08').map((r) => r.id), [1, 2])
})

test('un pago en procesamiento solo se resuelve una vez', () => {
  const deuda = { estado: 'Pendiente', transaccion: { estado: 'Procesando', medio: 'Tarjeta', referencia: 'DEMO-1' }, monto: 100 }
  const aprobada = resolverPago(deuda, 'aprobado', '2026-12-08')
  assert.equal(aprobada.estado, 'Pagado')
  assert.equal(aprobada.pago.referencia, 'DEMO-1')
  assert.equal(resolverPago(aprobada, 'aprobado', '2026-12-08'), null)
  assert.equal(resolverPago(deuda, 'rechazado', '2026-12-08').estado, 'Pendiente')
})

test('un pago registrado deja de aparecer en la lista operativa', () => {
  const deuda = { id: '1', estado: 'Pendiente', fechaLimite: '2026-12-08', monto: 125.5 }
  assert.equal(deudasVisibles([deuda], '2026-12-08').length, 1)
  assert.equal(deudasVisibles([{ ...deuda, estado: 'Pagado', pago: { fecha: '2026-12-08' } }], '2026-12-08').length, 0)
})
