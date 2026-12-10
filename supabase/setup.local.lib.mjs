import { readFileSync, writeFileSync } from 'node:fs'

export function versionNodeValida(version) {
  const [mayor, menor] = version.split('.').map(Number)
  return (mayor === 20 && menor >= 19) || mayor > 22 || (mayor === 22 && menor >= 12)
}

export function validarDestino(estado) {
  let db
  try { db = new URL(estado.DB_URL) } catch { throw new Error('La base indicada no es la instancia local esperada.') }
  if (estado.API_URL !== 'http://127.0.0.1:55321' || db.protocol !== 'postgresql:' || db.hostname !== '127.0.0.1' || db.port !== '55322' || db.pathname !== '/postgres') throw new Error('La instancia indicada no es el Supabase local esperado.')
}

export function leerVariables(ruta) {
  const vars = {}
  for (const linea of readFileSync(ruta, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const texto = linea.trim()
    if (!texto || texto.startsWith('#')) continue
    const m = texto.match(/^([A-Z][A-Z0-9_]*)=(.*)$/)
    if (!m) throw new Error(`Formato inválido en ${ruta}.`)
    if (Object.hasOwn(vars, m[1])) throw new Error(`Variable duplicada en ${ruta}: ${m[1]}`)
    vars[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return vars
}

export function crearArchivoSeguro(ruta, contenido) {
  try { writeFileSync(ruta, contenido, { flag: 'wx', mode: 0o600 }); return true }
  catch (error) { if (error.code === 'EEXIST') return false; throw error }
}

export function validarCuenta(email, clave, rol) {
  if (!new RegExp(`^${rol}-[a-z0-9-]+@example\\.test$`).test(email ?? '') || !clave || /[\r\n]/.test(clave)) throw new Error('Las credenciales deben pertenecer a cuentas sintéticas @example.test.')
}

export async function asegurarCuenta(admin, email, clave, rol) {
  validarCuenta(email, clave, rol)
  let encontrado
  for (let page = 1; ; page++) {
    const { data, error } = await admin.listUsers({ page, perPage: 100 })
    if (error) throw error
    encontrado = data.users.find(u => u.email?.toLowerCase() === email.toLowerCase())
    if (encontrado || data.users.length < 100) break
  }
  if (encontrado) {
    if (encontrado.app_metadata?.rol !== rol) throw new Error(`La cuenta sintética ${email} tiene un rol distinto; no se modificó.`)
    return false
  }
  const { error } = await admin.createUser({ email, password: clave, email_confirm: true, app_metadata: { rol } })
  if (error) throw error
  return true
}
