import test from 'node:test'
import assert from 'node:assert/strict'
import { detalleMensual } from './dashboard.js'

test('detalle mensual concilia categorías pagadas y pendientes por vencimiento', () => {
  const registros = [
    { id: 1, fechaLimite: '2026-12-01', estado: 'Pagado', tipo: 'Servicio', monto: 10.10 },
    { id: 2, fechaLimite: '2026-12-02', estado: 'Pendiente', tipo: 'Proveedor', monto: 20.20 },
    { id: 3, fechaLimite: '2027-01-01', estado: 'Pendiente', tipo: 'Servicio', monto: 99 },
  ]
  const resultado = detalleMensual(registros, '2026-12')
  assert.deepEqual(resultado.pendientes.map(r => r.id), [2])
  assert.equal(resultado.total, 30.3)
  assert.deepEqual(resultado.categorias.filter(c => c.total).map(c => [c.tipo, c.total, c.porcentaje.toFixed(2)]), [['Servicio', 10.1, '33.33'], ['Proveedor', 20.2, '66.67']])
  assert.equal(resultado.estado, 'pendiente')
})

test('distingue mes vacío, completamente pagado e importe cero', () => {
  assert.equal(detalleMensual([], '2026-12').estado, 'vacio')
  const pagado = detalleMensual([{ fechaLimite: '2026-12-01', estado: 'Pagado', tipo: 'Servicio', monto: 0 }], '2026-12')
  assert.equal(pagado.estado, 'pagado')
  assert.ok(pagado.categorias.every(c => c.porcentaje === 0))
})
