import test from 'node:test'
import assert from 'node:assert/strict'
import { crearOperaciones, datosRecibo, mapearRecibo } from './operaciones.js'

test('las escrituras solo incluyen campos autorizados por la base', () => {
  assert.deepEqual(datosRecibo({ tipo: 'Servicio', empresa: 'Agua', codigo: 'A1', fechaLimite: '2026-12-09', monto: 30, estado: 'Pagado', creadoPor: 'otro' }), {
    tipo: 'Servicio', empresa: 'Agua', codigo: 'A1', fecha_limite: '2026-12-09', monto: 30,
  })
})

test('errores de red y Storage se propagan sin confirmar operaciones', async () => {
  const fallo = new Error('red no disponible')
  const api = crearOperaciones({
    from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ error: fallo }) }) }) }),
    storage: { from: () => ({ upload: async () => ({ error: fallo }) }) },
  })
  await assert.rejects(api.crear({ codigo: 'A1' }), fallo)
  await assert.rejects(api.subir(new Blob(['prueba'], { type: 'application/pdf' })), fallo)
  await assert.rejects(api.subir(new Blob(['prueba'], { type: 'text/plain' })), /PDF o imagen/)
})

test('el pago vigente y la transacción abierta provienen de sus tablas', () => {
  const r = mapearRecibo({ id: '1', monto: '12.50', fecha_limite: '2026-12-09', prestamo_id: null },
    [{ id: 'p1', recibo_id: '1', monto: '12.50', comprobante_path: 'a.pdf', anulado_en: null }],
    [{ recibo_id: '1', estado: 'incierta' }])
  assert.equal(r.monto, 12.5)
  assert.equal(r.pago.id, 'p1')
  assert.equal(r.pago.fotoPath, 'a.pdf')
  assert.equal(r.transaccion.estado, 'Procesando')
})
