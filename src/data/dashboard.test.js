import test from 'node:test'
import assert from 'node:assert/strict'
import { composicionMes, resumenDashboard } from './dashboard.js'

test('barras apiladas: mes sin obligaciones', () => {
  const m = composicionMes([{ fechaLimite: '2026-11-03', estado: 'Pendiente', monto: 10 }], '2026-12')
  assert.deepEqual([m.total, m.pagado, m.pendiente], [0, 0, 0])
})

test('barras apiladas: mes completamente pagado', () => {
  const m = composicionMes([
    { fechaLimite: '2026-12-03', estado: 'Pagado', monto: 10.1, pago: { monto: 12, fecha: '2027-01-04' } },
    { fechaLimite: '2026-12-20', estado: 'Pagado', monto: 0.2, pago: { monto: 0.2, fecha: '2026-11-30' } },
  ], '2026-12')
  // Se usa el importe original por vencimiento, no el pago efectivo ni su fecha.
  assert.deepEqual([m.total, m.pagado, m.pendiente], [10.3, 10.3, 0])
})

test('barras apiladas: mes mixto, la suma coincide exactamente con el total (céntimos)', () => {
  const recibos = [
    { fechaLimite: '2026-12-01', estado: 'Pagado', monto: 0.1 },
    { fechaLimite: '2026-12-02', estado: 'Pendiente', monto: 0.2 },
    { fechaLimite: '2026-12-31', estado: 'Pendiente', monto: 1234567.89, transaccion: { estado: 'Procesando' } },
    { fechaLimite: '2027-01-01', estado: 'Pagado', monto: 99 },
    // Pagado durante diciembre pero con vencimiento de noviembre: no cuenta en diciembre.
    { fechaLimite: '2026-11-30', estado: 'Pagado', monto: 50, pago: { fecha: '2026-12-05', monto: 50 } },
  ]
  const m = composicionMes(recibos, '2026-12')
  assert.equal(m.pagado, 0.1)
  assert.equal(m.pendiente, 1234568.09)
  assert.equal(m.total, 1234568.19)
  assert.equal(m.pagadoCentimos + m.pendienteCentimos, m.totalCentimos)
})

test('barras apiladas: 12 meses con cambio de año y totales coherentes', () => {
  const recibos = [
    { fechaLimite: '2026-12-15', estado: 'Pagado', monto: 30 },
    { fechaLimite: '2026-12-16', estado: 'Pendiente', monto: 20 },
    { fechaLimite: '2027-01-10', estado: 'Pendiente', monto: 5 },
    { fechaLimite: '2027-01-11', estado: 'Pagado', monto: 7 },
  ]
  const { meses } = resumenDashboard(recibos, '2027-01-02')
  assert.equal(meses.length, 12)
  assert.deepEqual(meses.slice(-2).map(m => [m.mes, m.pagado, m.pendiente, m.total]), [['2026-12', 30, 20, 50], ['2027-01', 7, 5, 12]])
  for (const m of meses) assert.equal(m.pagadoCentimos + m.pendienteCentimos, m.totalCentimos)
})

test('resume obligaciones por vencimiento y mantiene centavos al cruzar el año', () => {
  const recibos = [
    { fechaLimite: '2025-12-30', estado: 'Pendiente', monto: 0.1, tipo: 'Servicio' },
    { fechaLimite: '2026-01-01', estado: 'Pendiente', monto: 0.2, tipo: 'Servicio' },
    { fechaLimite: '2026-02-01', estado: 'Pendiente', monto: 5, tipo: 'Servicio' },
    { fechaLimite: '2026-01-01', estado: 'Pagado', monto: 2, tipo: 'Servicio' },
  ]
  const r = resumenDashboard(recibos, '2026-01-15')
  assert.equal(r.total, 0.3)
  assert.equal(r.pendientes.length, 2)
  assert.equal(r.meses[10].mes, '2025-12')
  assert.equal(r.meses[11].total, 2.2)
})
