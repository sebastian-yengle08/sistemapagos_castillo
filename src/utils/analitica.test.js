import test from 'node:test'
import assert from 'node:assert/strict'
import { datosPeriodo, escalaGrafico } from './analitica.js'
import { fechaLimaDeInstante, formatoFecha } from './fechas.js'

test('separa vencimientos, pagos efectivos y saldo actual', () => {
  const recibos = [
    { fechaLimite: '2026-12-10', estado: 'Pendiente', monto: 100 },
    { fechaLimite: '2026-12-12', estado: 'Pagado', monto: 50, pago: { fecha: '2027-01-02', monto: 55 } },
    { fechaLimite: '2026-11-29', estado: 'Pagado', monto: 20, pago: { fecha: '2026-12-01', monto: 22 } },
  ]
  const datos = datosPeriodo(recibos, '2026-12')
  assert.equal(datos.totalObligaciones, 150)
  assert.equal(datos.saldoActual, 100)
  assert.equal(datos.totalPagado, 22)
  assert.equal(datos.pagos.length, 1)
})

test('suma pagos efectivos con exactitud de céntimos', () => {
  const recibos = [0.1, 0.2].map((monto, i) => ({ id: i, estado: 'Pagado', fechaLimite: '2025-12-31', monto, pago: { fecha: '2026-01-01', monto } }))
  const datos = datosPeriodo(recibos, '2026-01')
  assert.equal(datos.totalPagado, 0.3)
  assert.equal(datos.totalObligaciones, 0)
})

test('el eje incluye cero y las alturas son proporcionales sin mínimos artificiales', () => {
  const escala = escalaGrafico([0, 125, 510])
  assert.equal(escala.altura(0), 0)
  assert.equal(escala.altura(125), 125 / escala.maximo * 100)
  assert.ok(escala.maximo >= 510)
  assert.deepEqual(escala.marcas, [escala.maximo, escala.maximo * .75, escala.maximo * .5, escala.maximo * .25, 0])
})

test('conserva la fecha civil y convierte instantes al día de Lima', () => {
  assert.equal(formatoFecha('2026-12-09'), '09/12/2026')
  assert.equal(fechaLimaDeInstante('2026-12-10T04:59:00Z'), '2026-12-09')
  assert.equal(fechaLimaDeInstante('2026-12-10T05:00:00Z'), '2026-12-10')
})
