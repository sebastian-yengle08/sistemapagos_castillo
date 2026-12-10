import { existsSync } from 'node:fs'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import { createClient } from '@supabase/supabase-js'
import { asegurarCuenta, crearArchivoSeguro, leerVariables, validarCuenta, validarDestino, versionNodeValida } from './setup.local.lib.mjs'

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const envPublico = resolve(raiz, '.env.local'), envCuentas = resolve(raiz, '.env.test.local')
const URL_LOCAL = 'http://127.0.0.1:55321'
const opciones = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const secretos = []
const entorno = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('SUPABASE_')))

function ejecutar(programa, args, { salida = false } = {}) {
  const r = spawnSync(programa, args, { cwd: raiz, env: entorno, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024 })
  if (r.error || r.status !== 0) throw new Error(`Falló ${programa} ${args.join(' ')}. Comprueba Docker, los puertos locales y la conexión a npm.`)
  return salida ? r.stdout : ''
}
function supabase(accion, salida = false) {
  // Solo argumentos literales: no se pasan URLs, banderas remotas ni entradas del usuario al shell.
  const comando = `npx.cmd --yes supabase@3.5.0 ${accion}`
  return process.platform === 'win32'
    ? ejecutar(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', comando], { salida })
    : ejecutar('npx', ['--yes', 'supabase@3.5.0', ...accion.split(' ')], { salida })
}

async function iniciar() {
  if (!versionNodeValida(process.versions.node)) throw new Error('Se requiere Node 20.19+ o 22.12+; Node 21 no es compatible.')
  if (existsSync(envPublico) && leerVariables(envPublico).VITE_SUPABASE_URL !== URL_LOCAL) throw new Error('.env.local no apunta a la instancia local; no se modificó.')
  if (existsSync(envCuentas)) {
    const c = leerVariables(envCuentas)
    validarCuenta(c.GERENTE_EMAIL, c.CLAVE_SINTETICA, 'gerente')
    validarCuenta(c.ASISTENTE_EMAIL, c.CLAVE_SINTETICA, 'asistente')
  }
  ejecutar('docker', ['version', '--format', '{{.Server.Version}}'])
  console.log('Docker disponible. Iniciando Supabase local…')
  supabase('start')
  let estado
  try { estado = JSON.parse(supabase('status -o json', true)) } catch { throw new Error('No se pudo leer el estado local de Supabase.') }
  validarDestino(estado)
  if (!estado.ANON_KEY || !estado.SERVICE_ROLE_KEY) throw new Error('Faltan las claves locales de Supabase.')
  secretos.push(estado.SERVICE_ROLE_KEY, estado.ANON_KEY)
  const existente = existsSync(envPublico) ? leerVariables(envPublico) : null
  if (existente && ![estado.ANON_KEY, estado.PUBLISHABLE_KEY].includes(existente.VITE_SUPABASE_ANON_KEY)) throw new Error('.env.local tiene una clave distinta de la instancia local; no se modificó.')
  supabase('migration up')
  crearArchivoSeguro(envPublico, `VITE_SUPABASE_URL=${URL_LOCAL}\nVITE_SUPABASE_ANON_KEY=${estado.ANON_KEY}\n`)
  const publica = leerVariables(envPublico)
  if (publica.VITE_SUPABASE_URL !== URL_LOCAL || ![estado.ANON_KEY, estado.PUBLISHABLE_KEY].includes(publica.VITE_SUPABASE_ANON_KEY)) throw new Error('.env.local cambió durante la preparación; no se modificó.')
  const sufijo = randomUUID().slice(0, 8), clave = randomBytes(24).toString('base64url')
  crearArchivoSeguro(envCuentas, `GERENTE_EMAIL=gerente-${sufijo}@example.test\nASISTENTE_EMAIL=asistente-${sufijo}@example.test\nCLAVE_SINTETICA=${clave}\n`)
  const cuentas = leerVariables(envCuentas)
  validarCuenta(cuentas.GERENTE_EMAIL, cuentas.CLAVE_SINTETICA, 'gerente')
  validarCuenta(cuentas.ASISTENTE_EMAIL, cuentas.CLAVE_SINTETICA, 'asistente')
  secretos.push(cuentas.CLAVE_SINTETICA)
  const admin = createClient(URL_LOCAL, estado.SERVICE_ROLE_KEY, opciones)
  for (const [rol, email] of [['gerente', cuentas.GERENTE_EMAIL], ['asistente', cuentas.ASISTENTE_EMAIL]]) {
    await asegurarCuenta(admin.auth.admin, email, cuentas.CLAVE_SINTETICA, rol)
    const usuario = createClient(URL_LOCAL, publica.VITE_SUPABASE_ANON_KEY, opciones)
    const login = await usuario.auth.signInWithPassword({ email, password: cuentas.CLAVE_SINTETICA })
    if (login.error) throw new Error(`No se pudo acceder a la cuenta sintética ${email}; no se cambiaron sus credenciales.`)
    const vigente = await usuario.rpc('rol_actual')
    if (vigente.error || vigente.data !== rol) throw new Error(`La cuenta sintética ${email} no tiene un rol activo válido.`)
    await usuario.auth.signOut({ scope: 'local' })
  }
  ejecutar(process.execPath, ['supabase/tests/cargar_prototipo.local.mjs'])
  console.log(`\nEntorno local listo. Credenciales sintéticas:\nGerente: ${cuentas.GERENTE_EMAIL}\nAsistente: ${cuentas.ASISTENTE_EMAIL}\nContraseña: ${cuentas.CLAVE_SINTETICA}\n\nInicia la aplicación con npm run dev.`)
}

iniciar().catch(error => {
  let mensaje = error.message || 'Error inesperado.'
  for (const secreto of secretos) if (secreto) mensaje = mensaje.replaceAll(secreto, '[oculto]')
  console.error(`No se pudo preparar el entorno local: ${mensaje}`)
  process.exitCode = 1
})
