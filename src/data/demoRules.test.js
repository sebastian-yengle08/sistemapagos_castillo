import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deudasVisibles, esOperativa, resolverPago } from './demoRules.js'

test('3.4.C.3: solo impagas del mes actual y anteriores; pagadas y futuras excluidas', () => {
  const hoy = '2026-12-13'
  const deudas = [
    { id: 'impaga-mes', estado: 'Pendiente', fechaLimite: '2026-12-20' },
    { id: 'impaga-anterior', estado: 'Pendiente', fechaLimite: '2025-11-05' },
    { id: 'pagada-mes', estado: 'Pagado', fechaLimite: '2026-12-02', pago: { fecha: '2026-12-02' } },
    { id: 'pagada-anterior', estado: 'Pagado', fechaLimite: '2026-10-02', pago: { fecha: '2026-10-03' } },
    { id: 'futura', estado: 'Pendiente', fechaLimite: '2027-01-05' },
    { id: 'pagada-futura', estado: 'Pagado', fechaLimite: '2027-01-05', pago: { fecha: '2026-12-10' } },
  ]
  assert.deepEqual(deudasVisibles(deudas, hoy).map((r) => r.id), ['impaga-anterior', 'impaga-mes'])
  // Incluir futuras nunca reincorpora pagadas.
  assert.deepEqual(deudasVisibles(deudas, hoy, true).map((r) => r.id), ['impaga-anterior', 'impaga-mes', 'futura'])
  assert.equal(esOperativa(deudas[2]), false)
  assert.equal(esOperativa(deudas[0]), true)
})

test('3.4.C.3: cambio de año: diciembre anterior visible en enero', () => {
  const deudas = [{ id: 1, estado: 'Pendiente', fechaLimite: '2026-12-31' }, { id: 2, estado: 'Pagado', fechaLimite: '2026-12-31' }]
  assert.deepEqual(deudasVisibles(deudas, '2027-01-01').map((r) => r.id), [1])
})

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
