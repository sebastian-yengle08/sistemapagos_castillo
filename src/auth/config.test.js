// PRUEBAS UNITARIAS (sin Supabase ni mocks): configuración pública y validación del formulario.
import test from 'node:test'
import assert from 'node:assert/strict'
import { leerConfig, MENSAJES_CONFIG } from './config.js'
import { validarCredenciales } from './validacion.js'

const jwt = (payload) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.firma`
const URL_OK = 'https://proyecto-de-prueba.supabase.co'

test('configuración válida con clave anon (JWT) o publishable', () => {
  assert.deepEqual(leerConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_ANON_KEY: jwt({ role: 'anon' }) }).ok, true)
  const r = leerConfig({ VITE_SUPABASE_URL: `${URL_OK}/`, VITE_SUPABASE_ANON_KEY: 'sb_publishable_ejemplo' })
  assert.equal(r.ok, true)
  assert.equal(r.url, URL_OK)
})

test('falta configuración: estado de error, sin valores por defecto ni modo simulado', () => {
  for (const env of [undefined, {}, { VITE_SUPABASE_URL: URL_OK }, { VITE_SUPABASE_ANON_KEY: 'k' }, { VITE_SUPABASE_URL: ' ', VITE_SUPABASE_ANON_KEY: ' ' }]) {
    const r = leerConfig(env)
    assert.equal(r.ok, false)
    assert.equal(r.motivo, 'faltan_variables')
    assert.ok(MENSAJES_CONFIG[r.motivo])
  }
})

test('URL inválida, sin https o con clave de servicio → rechazada', () => {
  assert.equal(leerConfig({ VITE_SUPABASE_URL: 'no es una url', VITE_SUPABASE_ANON_KEY: 'k' }).motivo, 'url_invalida')
  assert.equal(leerConfig({ VITE_SUPABASE_URL: 'http://proyecto.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' }).motivo, 'url_insegura')
  assert.equal(leerConfig({ DEV: true, VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'k' }).ok, true)
  assert.equal(leerConfig({ DEV: false, VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'k' }).motivo, 'url_insegura')
  assert.equal(leerConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_ANON_KEY: jwt({ role: 'service_role' }) }).motivo, 'clave_de_servicio')
  assert.equal(leerConfig({ VITE_SUPABASE_URL: URL_OK, VITE_SUPABASE_ANON_KEY: 'sb_secret_ejemplo' }).motivo, 'clave_de_servicio')
})

test('validación del formulario: campos vacíos, correo mal formado y contraseña', () => {
  assert.deepEqual(validarCredenciales('', ''), { correo: 'Escribe tu correo.', clave: 'Escribe tu contraseña.' })
  assert.ok(validarCredenciales('no-es-correo', 'x').correo)
  assert.ok(validarCredenciales('a@b', 'x').correo)
  assert.ok(validarCredenciales(`${'a'.repeat(250)}@b.co`, 'x').correo)
  assert.ok(validarCredenciales('a@b.co', 'x'.repeat(300)).clave)
  assert.deepEqual(validarCredenciales('  persona@ejemplo.com  ', 'cualquier cosa'), {})
})

test('los mensajes de validación no revelan si una cuenta existe', () => {
  const todos = JSON.stringify(validarCredenciales('', ''))
  assert.doesNotMatch(todos, /existe|registrad|encontr/i)
})
