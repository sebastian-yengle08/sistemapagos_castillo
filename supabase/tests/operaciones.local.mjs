import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { crearOperaciones } from '../../src/data/operaciones.js'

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
