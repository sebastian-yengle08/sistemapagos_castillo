// PRUEBAS ESTÁTICAS del código fuente: el PIN y cualquier acceso alterno ya no existen en la operación normal.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const SRC = fileURLToPath(new URL('..', import.meta.url))
const archivos = readdirSync(SRC, { recursive: true })
  .map((f) => join(SRC, String(f)))
  .filter((f) => /\.(jsx?|css)$/.test(f) && !/\.test\.js$/.test(f))
const texto = (f) => readFileSync(f, 'utf8')

test('no existen los archivos del PIN', () => {
  assert.equal(existsSync(join(SRC, 'config', 'pins.js')), false)
  assert.equal(existsSync(join(SRC, 'utils', 'hash.js')), false)
  assert.equal(existsSync(join(SRC, 'pages', 'PinPage.jsx')), false)
})

test('ningún archivo conserva hashes, contadores de intentos ni sesión simulada del PIN', () => {
  const prohibido = /PIN_HASHES|PIN_PREFIJO|hashPin|MAX_INTENTOS_PIN|BLOQUEO_PIN_SEG|intentosPin|pagosCastillo\.demo\.sesion|pin-key|PinPage/
  const halladas = archivos.filter((f) => prohibido.test(texto(f))).map((f) => relative(SRC, f))
  assert.deepEqual(halladas, [])
})

test('sin bypass: no hay ingreso por correo "simulado" ni rol decidido por el cliente', () => {
  const prohibido = /import\.meta\.env\.DEV[^\n]*(gerente|asistente)|\/\^gerente|sessionStorage\.setItem\([^)]*(perfil|rol)|localStorage\.setItem\([^)]*(perfil|rol)/i
  const halladas = archivos.filter((f) => prohibido.test(texto(f))).map((f) => relative(SRC, f))
  assert.deepEqual(halladas, [])
})

test('el rol nunca se lee del JWT ni de metadatos en el navegador', () => {
  const prohibido = /app_metadata|user_metadata/
  const sinComentarios = (f) => texto(f).replace(/^\s*\/\/.*$/gm, '') // los comentarios pueden explicar que NO se usan
  const halladas = archivos.filter((f) => prohibido.test(sinComentarios(f))).map((f) => relative(SRC, f))
  assert.deepEqual(halladas, [])
})

test('App.jsx solo muestra el contenido con sesión activa y perfil confirmado; el resto va al ingreso', () => {
  const app = texto(join(SRC, 'App.jsx'))
  assert.match(app, /estado !== 'activa' \|\| !perfil/)
  assert.ok(app.indexOf('LoginPage') < app.indexOf('RutasModulos'))
})

test('el formulario de ingreso declara autocompletado de gestores de contraseñas y alterna la visibilidad', () => {
  const f = texto(join(SRC, 'pages', 'LoginPage.jsx'))
  assert.match(f, /autoComplete="username"/)
  assert.match(f, /autoComplete="current-password"/)
  assert.match(f, /aria-pressed=\{verClave\}/)
  assert.match(f, /disabled=\{enviando\}/)
})

test('no hay claves ni credenciales escritas en el código', () => {
  const sospechoso = /sb_secret_|service_role|eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./
  const halladas = archivos.filter((f) => sospechoso.test(texto(f)) && !/auth[\\/]config\.js$/.test(f)).map((f) => relative(SRC, f))
  assert.deepEqual(halladas, [])
})
