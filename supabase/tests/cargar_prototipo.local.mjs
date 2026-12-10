// Carga explícita, aditiva e idempotente. No usa claves de administración ni modifica filas existentes.
import { readFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { crearOperaciones } from '../../src/data/operaciones.js'
import { sumarMeses } from '../../src/utils/fechas.js'
import { generarReportePdf } from '../../src/utils/reportePdf.js'

const env = path => Object.fromEntries(readFileSync(path, 'utf8').trim().split(/\r?\n/).map(line => { const i = line.indexOf('='); return [line.slice(0, i), line.slice(i + 1)] }))
const publica = env('.env.local'), cuentas = env('.env.test.local')
if (publica.VITE_SUPABASE_URL !== 'http://127.0.0.1:55321') throw new Error('La carga solo admite el Supabase local de este proyecto.')
const cliente = createClient(publica.VITE_SUPABASE_URL, publica.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const ingreso = await cliente.auth.signInWithPassword({ email: cuentas.ASISTENTE_EMAIL, password: cuentas.CLAVE_SINTETICA })
if (ingreso.error) throw ingreso.error
const api = crearOperaciones(cliente)
if ((await cliente.rpc('rol_actual')).data !== 'asistente') throw new Error('Se requiere la cuenta sintética del asistente.')
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())
let estado = await api.leer()
const nombreProveedor = 'Proveedor Prototipo Local'
let proveedor = estado.proveedores.find(p => p.nombre === nombreProveedor)
if (!proveedor) proveedor = await api.guardarProveedor({ nombre: nombreProveedor, destino: 'Efectivo' })
const voucher = async (mes) => {
  const texto = generarReportePdf({ mes, hoy, obligaciones: [], pagos: [], totalObligaciones: 0, totalPagado: 0, saldoActual: 0 })
  return api.subir(new Blob([texto], { type: 'application/pdf' }))
}
for (let offset = -11; offset <= -1; offset++) {
  const fecha = sumarMeses(`${hoy.slice(0, 7)}-01`, offset).slice(0, 7) + '-05'
  const codigo = `LOCAL-${fecha.slice(0, 7).replace('-', '')}`
  if (estado.recibos.some(r => r.codigo === codigo)) continue
  const recibo = await api.crear({ tipo: 'Servicio', empresa: 'Servicio Prototipo Local', codigo, fechaLimite: fecha, monto: 70 + (offset + 11) * 5 })
  await api.registrar(recibo.id, { fecha, medio: 'Efectivo', interes: 0, fotoPath: await voucher(fecha.slice(0, 7)), fotoHash: null })
}
for (const [codigo, fecha, monto] of [['LOCAL-VENCIDA', sumarMeses(hoy, -1), 135], ['LOCAL-PENDIENTE', hoy, 245]]) {
  if (!estado.recibos.some(r => r.codigo === codigo)) await api.crear({ tipo: 'Proveedor', empresa: proveedor.nombre, proveedorId: proveedor.id, codigo, fechaLimite: fecha, monto })
}
if (!estado.prestamos.some(p => p.entidad === 'Banco Prototipo Local')) {
  const primeraFecha = sumarMeses(hoy, -2)
  const id = await api.crearPrestamo({ entidad: 'Banco Prototipo Local', titular: 'Persona Sintética', numCuotas: 5, montoCuota: 120, primeraFecha })
  const cuotas = (await api.leer()).recibos.filter(r => r.prestamoId === id).sort((a, b) => a.cuota - b.cuota)
  for (const cuota of cuotas.slice(0, 2)) await api.registrar(cuota.id, { fecha: cuota.fechaLimite, medio: 'Efectivo', interes: 0, fotoPath: await voucher(cuota.fechaLimite.slice(0, 7)), fotoHash: null })
}
await cliente.auth.signOut({ scope: 'local' })
console.log('Carga local terminada. Los registros existentes se conservaron.')
