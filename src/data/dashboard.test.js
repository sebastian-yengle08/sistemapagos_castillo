import test from 'node:test'
import assert from 'node:assert/strict'
import { resumenDashboard } from './dashboard.js'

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
