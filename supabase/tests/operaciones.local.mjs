import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { crearOperaciones } from '../../src/data/operaciones.js'
import { datosPeriodo } from '../../src/utils/analitica.js'
import { generarReportePdf } from '../../src/utils/reportePdf.js'

const env = (path) => Object.fromEntries(readFileSync(path, 'utf8').trim().split(/\r?\n/).map(line => { const n = line.indexOf('='); return [line.slice(0, n), line.slice(n + 1)] }))
const pub = env('.env.local'), cuentas = env('.env.test.local')
if (pub.VITE_SUPABASE_URL !== 'http://127.0.0.1:55321') throw new Error('Solo se permite Supabase local')
const cliente = () => createClient(pub.VITE_SUPABASE_URL, pub.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const as = cliente(), ge = cliente()
for (const [c, email] of [[as, cuentas.ASISTENTE_EMAIL], [ge, cuentas.GERENTE_EMAIL]]) {
  const { error } = await c.auth.signInWithPassword({ email, password: cuentas.CLAVE_SINTETICA })
  if (error) throw error
}
const a = crearOperaciones(as), g = crearOperaciones(ge)
const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const datos = { tipo: 'Servicio', empresa: 'Prueba local', codigo: `TEST-${randomUUID().slice(0, 8)}`, fechaLimite: fecha, monto: 12 }
const proveedor = { nombre: `Proveedor ${randomUUID().slice(0, 8)}`, destino: 'Efectivo', celular: null, referencia: null }
await assert.rejects(g.guardarProveedor(proveedor))
const creadoProveedor = await a.guardarProveedor(proveedor)
await assert.rejects(g.guardarProveedor({ ...proveedor, id: creadoProveedor.id, nombre: 'Edición no autorizada' }))
await a.guardarProveedor({ ...proveedor, id: creadoProveedor.id, nombre: `${proveedor.nombre} actualizado` })
assert.ok((await g.leer()).proveedores.some(p => p.id === creadoProveedor.id && p.nombre.endsWith('actualizado')))
const relacionado = await a.crear({ ...datos, tipo: 'Proveedor', codigo: `PROV-${randomUUID().slice(0, 8)}`, proveedorId: creadoProveedor.id })
assert.equal((await a.leer()).recibos.find(r => r.id === relacionado.id).proveedorId, creadoProveedor.id)
await a.eliminar(relacionado.id, relacionado.version)
const prestamoDatos = { entidad: `Banco ${randomUUID().slice(0, 8)}`, titular: 'Persona Sintetica', numCuotas: 3, montoCuota: 50, primeraFecha: fecha }
await assert.rejects(g.crearPrestamo(prestamoDatos))
const prestamoId = await a.crearPrestamo(prestamoDatos)
await assert.rejects(g.editarPrestamo(prestamoId, prestamoDatos))
let calendario = (await a.leer()).recibos.filter(r => r.prestamoId === prestamoId).sort((x, y) => x.cuota - y.cuota)
assert.equal(calendario.length, 3)
await a.editarPrestamo(prestamoId, { ...prestamoDatos, montoCuota: 60 })
calendario = (await a.leer()).recibos.filter(r => r.prestamoId === prestamoId).sort((x, y) => x.cuota - y.cuota)
assert.equal(calendario[0].monto, 60)
const voucherCuota = await a.subir(new Blob(['%PDF-1.4 cuota'], { type: 'application/pdf' }))
const datosPagoCuota = { fecha, medio: 'Efectivo', interes: 0, fotoPath: voucherCuota, fotoHash: null }
await assert.rejects(g.registrar(calendario[0].id, datosPagoCuota))
await assert.rejects(a.registrar(calendario[1].id, datosPagoCuota))
await a.registrar(calendario[0].id, datosPagoCuota)
calendario = (await a.leer()).recibos.filter(r => r.prestamoId === prestamoId).sort((x, y) => x.cuota - y.cuota)
await assert.rejects(g.corregir(calendario[0].pago.id, { ...datosPagoCuota, medio: 'Transferencia', fotoPath: null }))
await a.corregir(calendario[0].pago.id, { ...datosPagoCuota, medio: 'Transferencia', fotoPath: null })
calendario = (await a.leer()).recibos.filter(r => r.prestamoId === prestamoId)
const periodo = datosPeriodo(calendario, fecha.slice(0, 7))
assert.equal(periodo.pagos.length, 1)
assert.equal(periodo.totalPagado, 60)
const pdf = generarReportePdf({ ...periodo, mes: fecha.slice(0, 7), hoy: fecha })
assert.match(pdf, /PAGOS EFECTUADOS/)
assert.match(pdf, /S\/ 60\.00/)
await assert.rejects(a.cancelarPrestamo(prestamoId, 'Prueba sintética'))
const cancelable = await a.crearPrestamo({ ...prestamoDatos, entidad: `Banco ${randomUUID().slice(0, 8)}` })
await assert.rejects(g.cancelarPrestamo(cancelable, 'Prueba sintética'))
await a.cancelarPrestamo(cancelable, 'Prueba sintética')
assert.ok(!(await a.leer()).prestamos.some(p => p.id === cancelable))
await assert.rejects(g.crear(datos))
const creada = await a.crear(datos)
assert.ok((await g.leer()).recibos.some(r => r.id === creada.id))
const editada = await a.editar(creada.id, creada.version, { ...datos, monto: 20 })
await assert.rejects(a.editar(creada.id, creada.version, datos))
const path = await a.subir(new Blob(['%PDF-1.4\nsynthetic'], { type: 'application/pdf' }))
await assert.rejects(g.subir(new Blob(['x'], { type: 'application/pdf' })))
await assert.rejects(a.subir(new Blob(['x'], { type: 'text/plain' })))
assert.equal((await fetch(await g.urlFirmada(path))).status, 200)
const pago = { fecha, medio: 'Efectivo', interes: 0, fotoPath: path, fotoHash: null }
const respuestas = await Promise.allSettled([a.registrar(creada.id, pago), a.registrar(creada.id, pago)])
assert.equal(respuestas.filter(r => r.status === 'fulfilled').length, 1)
let registro = (await a.leer()).recibos.find(r => r.id === creada.id)
assert.equal(registro.estado, 'Pagado')
await assert.rejects(a.eliminar(creada.id, editada.version))
await a.corregir(registro.pago.id, { ...pago, medio: 'Transferencia', fotoPath: null, motivo: 'Corrección de medio' })
registro = (await a.leer()).recibos.find(r => r.id === creada.id)
assert.equal(registro.pago.medio, 'Transferencia')
const historial = await as.from('pagos').select('id,anulado_en').eq('recibo_id', creada.id)
assert.equal(historial.data.length, 2)
assert.equal(historial.data.filter(p => p.anulado_en).length, 1)
const borrar = await a.crear({ ...datos, codigo: `TEST-${randomUUID().slice(0, 8)}` })
await a.eliminar(borrar.id, borrar.version)
assert.ok(!(await a.leer()).recibos.some(r => r.id === borrar.id))
await as.auth.signOut(); await ge.auth.signOut()
console.log('Operaciones reales: CRUD, RLS, comprobantes, concurrencia y corrección verificadas')
