import test from 'node:test'
import assert from 'node:assert/strict'
import { estadoVisible } from './estado.js'

test('clasifica vencimiento en los límites de tres días y conserva pagadas', () => {
  const hoy = '2026-12-30'
  const recibo = (fechaLimite, estado = 'Pendiente') => ({ fechaLimite, estado })
  assert.equal(estadoVisible(recibo('2026-12-29'), hoy), 'Vencido')
  assert.equal(estadoVisible(recibo('2026-12-30'), hoy), 'Vence pronto')
  assert.equal(estadoVisible(recibo('2027-01-02'), hoy), 'Vence pronto')
  assert.equal(estadoVisible(recibo('2027-01-03'), hoy), 'Pendiente')
  assert.equal(estadoVisible(recibo('2026-12-29', 'Pagado'), hoy), 'Pagado')
})
