import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validarDestino, validarCuenta, leerVariables, crearArchivoSeguro, versionNodeValida, asegurarCuenta } from '../setup.local.lib.mjs'

test('solo acepta la URL y la base de datos locales esperadas', () => {
  assert.doesNotThrow(() => validarDestino({ API_URL: 'http://127.0.0.1:55321', DB_URL: 'postgresql://postgres:postgres@127.0.0.1:55322/postgres' }))
  for (const estado of [{ API_URL: 'https://proyecto.supabase.co', DB_URL: 'postgresql://postgres:postgres@127.0.0.1:55322/postgres' }, { API_URL: 'http://127.0.0.1:55321', DB_URL: 'postgresql://postgres:postgres@otro:55322/postgres' }]) assert.throws(() => validarDestino(estado))
})

test('no sobrescribe archivos existentes y admite ejecución repetida', () => {
  const dir = mkdtempSync(join(tmpdir(), 'setup-local-'))
  try {
    const ruta = join(dir, '.env.local')
    assert.equal(crearArchivoSeguro(ruta, 'CLAVE=primera\n'), true)
    assert.equal(crearArchivoSeguro(ruta, 'CLAVE=segunda\n'), false)
    assert.equal(readFileSync(ruta, 'utf8'), 'CLAVE=primera\n')
    assert.deepEqual(leerVariables(ruta), { CLAVE: 'primera' })
    writeFileSync(ruta, 'CLAVE=una\nCLAVE=dos\n')
    assert.throws(() => leerVariables(ruta), /duplicada/)
  } finally { unlinkSync(join(dir, '.env.local')); rmdirSync(dir) }
})

test('comprueba la versión mínima de Node del proyecto', () => {
  for (const v of ['20.19.0', '22.12.0', '24.0.0']) assert.equal(versionNodeValida(v), true)
  for (const v of ['18.20.0', '20.18.9', '21.0.0', '22.11.0']) assert.equal(versionNodeValida(v), false)
})

test('reutiliza cuentas existentes y crea únicamente cuentas ausentes', async () => {
  const existentes = [{ email: 'gerente-demo@example.test', app_metadata: { rol: 'gerente' } }]
  const creadas = []
  const admin = { listUsers: async () => ({ data: { users: existentes }, error: null }), createUser: async (u) => { creadas.push(u); return { data: { user: u }, error: null } } }
  await asegurarCuenta(admin, 'gerente-demo@example.test', 'clave-sintetica', 'gerente')
  assert.equal(creadas.length, 0)
  await asegurarCuenta(admin, 'asistente-demo@example.test', 'clave-sintetica', 'asistente')
  assert.equal(creadas.length, 1)
  existentes[0].app_metadata.rol = 'asistente'
  await assert.rejects(asegurarCuenta(admin, 'gerente-demo@example.test', 'clave-sintetica', 'gerente'), /rol distinto/)
  assert.equal(creadas.length, 1)
  assert.throws(() => validarCuenta('gerente@empresa.com', 'clave', 'gerente'))
})

test('busca cuentas en páginas posteriores antes de crear', async () => {
  let intentosCreacion = 0
  const admin = {
    listUsers: async ({ page }) => ({ data: { users: page === 1 ? Array.from({ length: 100 }, (_, i) => ({ email: `otro-${i}@example.test` })) : [{ email: 'asistente-demo@example.test', app_metadata: { rol: 'asistente' } }] }, error: null }),
    createUser: async () => { intentosCreacion++; return { error: null } },
  }
  assert.equal(await asegurarCuenta(admin, 'asistente-demo@example.test', 'clave-sintetica', 'asistente'), false)
  assert.equal(intentosCreacion, 0)
})
