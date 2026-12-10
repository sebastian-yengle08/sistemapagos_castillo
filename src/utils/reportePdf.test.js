import test from 'node:test'
import assert from 'node:assert/strict'
import { generarReportePdf } from './reportePdf.js'

test('pagina tablas largas y repite encabezados sin páginas vacías', () => {
  const obligaciones = Array.from({ length: 80 }, (_, i) => ({ empresa: `Empresa ${i}`, tipo: 'Servicio', fechaLimite: '2026-12-01', monto: 12.5, estado: 'Pendiente' }))
  const pdf = generarReportePdf({ mes: '2026-12', hoy: '2026-12-09', obligaciones, pagos: [], totalObligaciones: 1000, totalPagado: 0, saldoActual: 1000 })
  const cantidad = Number(pdf.match(/\/Type \/Pages \/Count (\d+)/)[1])
  assert.ok(cantidad > 1)
  assert.equal((pdf.match(/\(EMPRESA \/ CATEGOR\\315A\)/g) || []).length, cantidad)
  assert.match(pdf, /PAGOS EFECTUADOS/)
  assert.match(pdf, /P\\341gina 1 de /)
})

test('incluye periodo parcial, tildes y colores semánticos sin cambiar importes', () => {
  const obligaciones = [
    { empresa: 'Prueba', tipo: 'Servicio', fechaLimite: '2026-12-09', estado: 'Pendiente', monto: 10 },
    { empresa: 'Prueba', tipo: 'Servicio', fechaLimite: '2026-12-01', estado: 'Pagado', monto: 20 },
  ]
  const pdf = generarReportePdf({ mes: '2026-12', hoy: '2026-12-09', obligaciones, pagos: [], totalObligaciones: 30, totalPagado: 0, saldoActual: 10 })
  assert.match(pdf, /Diciembre de 2026/)
  assert.match(pdf, /Per\\355odo parcial/)
  assert.match(pdf, /S\/ 30\.00/)
  assert.match(pdf, /0\.52 0\.31 0\.00 rg/)
  assert.match(pdf, /0\.04 0\.43 0\.28 rg/)
})
