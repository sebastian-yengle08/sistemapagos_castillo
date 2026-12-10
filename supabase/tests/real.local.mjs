// Exclusivamente para Supabase local: las credenciales se proporcionan por variables de entorno.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { crearServicioAuth } from '../../src/auth/servicio.js'

const url = process.env.LOCAL_SUPABASE_URL
const anonKey = process.env.LOCAL_SUPABASE_ANON_KEY
const serviceKey = process.env.LOCAL_SUPABASE_SERVICE_KEY
if (url !== 'http://127.0.0.1:55321' || !anonKey || !serviceKey) throw new Error('Se requieren credenciales del Supabase local en 127.0.0.1:55321')
const options = { auth: { persistSession: false, autoRefreshToken: false } }
const admin = createClient(url, serviceKey, options)
const client = () => createClient(url, anonKey, options)
const ok = ({ data, error }) => { if (error) throw error; return data }
const suffix = randomUUID().slice(0, 8)
const password = randomBytes(24).toString('base64url')
const users = {}
for (const role of ['gerente', 'asistente', 'invalido']) {
  const email = `${role}-${suffix}@example.test`
  ok(await admin.auth.admin.createUser({ email, password, email_confirm: true, app_metadata: { rol: role } }))
  users[role] = { email, client: client() }
}
writeFileSync('.env.test.local', `GERENTE_EMAIL=${users.gerente.email}\nASISTENTE_EMAIL=${users.asistente.email}\nCLAVE_SINTETICA=${password}\n`, { mode: 0o600 })
const gerente = users.gerente.client
const asistente = users.asistente.client
for (const role of ['gerente', 'asistente']) {
  const service = crearServicioAuth(users[role].client)
  assert.equal((await service.iniciarSesion(users[role].email, password)).perfil, role)
  assert.equal((await service.restaurar()).perfil, role)
}
const invalido = crearServicioAuth(users.invalido.client)
await assert.rejects(invalido.iniciarSesion(users.invalido.email, password), { codigo: 'sin_perfil' })
assert.equal((await users.invalido.client.auth.getSession()).data.session, null)
assert.ok((await client().from('recibos').select('*')).error)
assert.ok((await asistente.from('preferencias').select('*')).data.length === 0)
assert.equal((await gerente.from('preferencias').select('*')).error, null)
const fecha = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
const recibo = ok(await asistente.from('recibos').insert({ tipo: 'Servicio', empresa: 'Prueba local', codigo: `LOCAL-${suffix}`, fecha_limite: fecha, monto: 10 }).select().single())
assert.ok((await gerente.from('recibos').insert({ tipo: 'Servicio', empresa: 'Prueba local', codigo: `DENEGADO-${suffix}`, fecha_limite: fecha, monto: 10 })).error)
const path = `${randomUUID()}.pdf`
const file = Buffer.from('%PDF-1.4\n% prueba sintetica\n')
assert.ok((await gerente.storage.from('vouchers').upload(`${randomUUID()}.pdf`, file, { contentType: 'application/pdf' })).error)
ok(await asistente.storage.from('vouchers').upload(path, file, { contentType: 'application/pdf' }))
const publicUrl = `${url}/storage/v1/object/public/vouchers/${path}`
assert.notEqual((await fetch(publicUrl)).status, 200)
const signed = ok(await gerente.storage.from('vouchers').createSignedUrl(path, 120))
assert.equal((await fetch(signed.signedUrl)).status, 200)
const params = { p_recibo_id: recibo.id, p_interes: 0, p_fecha: fecha, p_medio: 'Efectivo', p_comprobante_path: path, p_comprobante_hash: null }
const pagos = await Promise.all([asistente.rpc('registrar_pago', params), asistente.rpc('registrar_pago', params)])
assert.equal(pagos.filter(p => !p.error).length, 1)
assert.equal(pagos.filter(p => p.error?.message === 'ya_pagado').length, 1)
assert.equal(ok(await asistente.from('pagos').select('id').eq('recibo_id', recibo.id)).length, 1)
await crearServicioAuth(asistente).cerrarSesion()
assert.equal(await crearServicioAuth(asistente).restaurar(), null)
await crearServicioAuth(gerente).cerrarSesion()
console.log('Integración local: Auth, RLS, Storage y concurrencia verificadas')
