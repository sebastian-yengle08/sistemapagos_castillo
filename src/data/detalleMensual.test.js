import test from 'node:test'
import assert from 'node:assert/strict'
import { detalleMensual, pagosPorEntidad } from './dashboard.js'

test('detalle mensual concilia pagadas y pendientes por vencimiento', () => {
  const registros = [
    { id: 1, fechaLimite: '2026-12-01', estado: 'Pagado', tipo: 'Servicio', monto: 10.10 },
    { id: 2, fechaLimite: '2026-12-02', estado: 'Pendiente', tipo: 'Proveedor', monto: 20.20 },
    { id: 3, fechaLimite: '2027-01-01', estado: 'Pendiente', tipo: 'Servicio', monto: 99 },
  ]
  const resultado = detalleMensual(registros, '2026-12')
  assert.deepEqual(resultado.pendientes.map(r => r.id), [2])
  assert.equal(resultado.total, 30.3)
  assert.equal(resultado.estado, 'pendiente')
})

test('distingue mes vacío, completamente pagado e importe cero', () => {
  assert.equal(detalleMensual([], '2026-12').estado, 'vacio')
  const pagado = detalleMensual([{ fechaLimite: '2026-12-01', estado: 'Pagado', tipo: 'Servicio', monto: 0 }], '2026-12')
  assert.equal(pagado.estado, 'pagado')
})

test('pagos por entidad suma lo pagado del mes por vencimiento, en céntimos exactos', () => {
  const registros = [
    { fechaLimite: '2026-12-01', estado: 'Pagado', empresa: 'Luz del Sur', monto: 0.1, pago: { monto: 0.1 } },
    { fechaLimite: '2026-12-15', estado: 'Pagado', empresa: 'Luz del Sur', monto: 0.2, pago: { monto: 0.2 } },
    { fechaLimite: '2026-12-10', estado: 'Pagado', empresa: 'Sedapal', monto: 50, pago: { monto: 52.5 } },
    { fechaLimite: '2026-12-20', estado: 'Pendiente', empresa: 'Sedapal', monto: 80 },
    { fechaLimite: '2026-11-30', estado: 'Pagado', empresa: 'Claro', monto: 40, pago: { monto: 40 } },
  ]
  assert.deepEqual(pagosPorEntidad(registros, '2026-12'), [{ entidad: 'Sedapal', total: 52.5 }, { entidad: 'Luz del Sur', total: 0.3 }])
  assert.deepEqual(pagosPorEntidad(registros, '2026-10'), [])
})
