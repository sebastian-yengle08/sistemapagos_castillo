import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizarMonto, extraerMontos, extraerFechas, extraerOperacion, compararVoucher } from './voucher.js'

test('normalizarMonto: formatos peruanos y europeos', () => {
  assert.equal(normalizarMonto('1,250.00'), 1250)
  assert.equal(normalizarMonto('1.250,00'), 1250)
  assert.equal(normalizarMonto('50,5'), 50.5)
  assert.equal(normalizarMonto('120'), 120)
  assert.equal(normalizarMonto('abc'), null)
})

test('extraerMontos: con S/, PEN y sueltos con decimales', () => {
  assert.deepEqual(extraerMontos('Monto pagado S/ 1,250.00').includes(1250), true)
  assert.deepEqual(extraerMontos('PEN 60.00 comisión 0.00').includes(60), true)
  assert.deepEqual(extraerMontos('Yape  S/.5').includes(5), true)
  assert.deepEqual(extraerMontos('Total: 37,90').includes(37.9), true)
})

test('extraerFechas: numéricas y con nombre de mes', () => {
  assert.ok(extraerFechas('Fecha: 15/12/2026 10:31').includes('2026-12-15'))
  assert.ok(extraerFechas('15-12-26').includes('2026-12-15'))
  assert.ok(extraerFechas('2026-12-15T10:00').includes('2026-12-15'))
  assert.ok(extraerFechas('15 dic. 2026 - 08:12 pm').includes('2026-12-15'))
  assert.ok(extraerFechas('Lunes, 15 de diciembre de 2026').includes('2026-12-15'))
  assert.ok(extraerFechas('01 set 2026').includes('2026-09-01'))
})

test('extraerOperacion: variantes comunes', () => {
  assert.equal(extraerOperacion('N° de operación: 04587123'), '04587123')
  assert.equal(extraerOperacion('Nro. operacion 123456789'), '123456789')
  assert.equal(extraerOperacion('Código de operación\n00987654'), '00987654')
  assert.equal(extraerOperacion('Sin datos'), null)
})

const voucherBcp = `BCP Constancia de pago de servicios
Empresa: CLARO PERU
Código de usuario: 24512141241
Fecha: 15/12/2026 09:41
Importe pagado S/ 1.00
N° de operación: 07766554`

test('compararVoucher: voucher que coincide', () => {
  const r = compararVoucher(voucherBcp, { monto: 1, fecha: '2026-12-15', referencias: ['24512141241'] })
  assert.equal(r.monto, 'coincide')
  assert.equal(r.fecha, 'coincide')
  assert.equal(r.referencia, 'coincide')
  assert.equal(r.operacion, '07766554')
  assert.equal(r.resultado, 'coincide')
})

test('compararVoucher: monto distinto es discrepancia', () => {
  const r = compararVoucher(voucherBcp, { monto: 500, fecha: '2026-12-15', referencias: [] })
  assert.equal(r.monto, 'no_coincide')
  assert.equal(r.referencia, null)
  assert.equal(r.resultado, 'discrepancia')
})

test('compararVoucher: fecha distinta y referencia ausente', () => {
  const r = compararVoucher(voucherBcp, { monto: 1, fecha: '2026-12-14', referencias: ['F998821213'] })
  assert.equal(r.fecha, 'no_coincide')
  assert.equal(r.referencia, 'no_encontrado')
  assert.equal(r.resultado, 'discrepancia')
})

test('compararVoucher: texto ilegible es sin_lectura', () => {
  assert.equal(compararVoucher('', { monto: 1, fecha: '2026-12-15' }).resultado, 'sin_lectura')
  assert.equal(compararVoucher('~~ ## ..', { monto: 1, fecha: '2026-12-15' }).resultado, 'sin_lectura')
})
