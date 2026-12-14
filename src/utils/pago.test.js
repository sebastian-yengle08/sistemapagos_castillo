import test from 'node:test'
import assert from 'node:assert/strict'
import { textoCuota, validarPago } from './pago.js'

const base = { totalPagado: 100, montoBase: 100, fecha: '2026-05-10', hoy: '2026-05-10', medio: 'Transferencia', tieneFoto: true }

test('datos completos y válidos no tienen errores', () => {
  assert.deepEqual(validarPago(base), {})
})

test('exige comprobante, medio y fecha', () => {
  const e = validarPago({ ...base, tieneFoto: false, medio: null, fecha: '' })
  assert.equal(e.foto, 'Sube el comprobante.')
  assert.equal(e.medio, 'Elige cómo se pagó.')
  assert.equal(e.fecha, 'Elige la fecha de pago.')
})

test('la fecha de pago no puede ser futura', () => {
  assert.match(validarPago({ ...base, fecha: '2026-05-11' }).fecha, /posterior a hoy/)
})

test('el monto debe ser mayor a cero y no menor al del recibo o cuota', () => {
  assert.match(validarPago({ ...base, totalPagado: 0 }).monto, /mayor a cero/)
  assert.match(validarPago({ ...base, totalPagado: 90 }).monto, /del recibo \(S\/\s100\.00\)/)
  assert.match(validarPago({ ...base, totalPagado: 90, esCuota: true }).monto, /de la cuota/)
  assert.equal(validarPago({ ...base, totalPagado: 90, corrigiendo: true }).monto, undefined)
})

test('valida la mora o interés solo cuando se agrega', () => {
  assert.match(validarPago({ ...base, agregarInteres: true, interesTexto: 'abc', interesNum: NaN }).interes, /monto válido/)
  assert.match(validarPago({ ...base, agregarInteres: true, interesTexto: '-1', interesNum: -1 }).interes, /negativo/)
  assert.match(validarPago({ ...base, agregarInteres: true, interesTexto: '500', interesNum: 500 }).interes, /mayor al monto de la cuota/)
  assert.equal(validarPago({ ...base, agregarInteres: true, interesTexto: '', interesNum: 0 }).interes, undefined)
  assert.equal(validarPago({ ...base, agregarInteres: false, interesTexto: 'abc', interesNum: NaN }).interes, undefined)
})

test('texto de cuota con el préstamo o, si no está, con el código', () => {
  const cuota = { prestamoId: 'p1', cuota: 3, codigo: 'PRE-0001-C3/12' }
  assert.equal(textoCuota(cuota, [{ id: 'p1', numCuotas: 24 }]), 'Cuota 3 de 24')
  assert.equal(textoCuota(cuota, []), 'Cuota 3 de 12')
  assert.equal(textoCuota({ prestamoId: 'p1', codigo: 'PRE-0001-C5/10' }), 'Cuota 5 de 10')
  assert.equal(textoCuota({ prestamoId: 'p1', cuota: 2, codigo: 'X' }), 'Cuota 2')
  assert.equal(textoCuota({ codigo: 'PRE-0001-C3/12' }), null)
})
