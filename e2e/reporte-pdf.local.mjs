// Validación del PDF mensual con datos sintéticos conocidos (Supabase local 55321 o instancia aislada 56621).
// SMTP simulado (REPORTE_SMTP=simulado): no contacta ningún servidor de correo; guarda el adjunto en disco.
// Uso (desde la raíz): $env:MES="AAAA-MM"; node e2e/reporte-pdf.local.mjs   — el mes, el anterior y el siguiente deben estar libres.
import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { readFileSync, readdirSync, mkdirSync, copyFileSync } from 'node:fs'
import { createClient } from '@supabase/supabase-js'
import { leerVariables } from '../supabase/setup.local.lib.mjs'
import { crearRepositorio } from '../api/_lib/repositorio.js'
import { crearTransporte } from '../api/_lib/transporte.js'
import { enviarReporte, nombreDelMes } from '../api/_lib/reporte.js'

const URL = leerVariables('.env.local').VITE_SUPABASE_URL
const pub = leerVariables('.env.local'), cuentas = leerVariables('.env.test.local')
assert.match(URL, /^http:\/\/127\.0\.0\.1:(55321|56621)$/, 'Solo Supabase local (55321) o la instancia aislada (56621)')
const estado = JSON.parse(execSync('npx.cmd --yes supabase@3.5.0 status -o json', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))
assert.equal(estado.API_URL, URL)
const op = { auth: { persistSession: false, autoRefreshToken: false } }
const servicio = createClient(URL, estado.SERVICE_ROLE_KEY, op)
const sesion = async (rol) => { const c = createClient(URL, pub.VITE_SUPABASE_ANON_KEY, op); const r = await c.auth.signInWithPassword({ email: cuentas[`${rol.toUpperCase()}_EMAIL`], password: cuentas.CLAVE_SINTETICA }); if (r.error) throw r.error; return { c, id: r.data.user.id } }
const ok = (r) => { if (r.error) throw new Error(`${r.error.message} ${r.error.hint ?? ''}`); return r.data }

const MES = process.env.MES || '2024-07'
const desplazar = (mes, n) => { const d = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1 + n, 1)); return d.toISOString().slice(0, 7) }
const ANT = desplazar(MES, -1), SIG = desplazar(MES, 1)
const dmy = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`
const sufijo = randomUUID().slice(0, 6).toUpperCase()
for (const m of [ANT, MES, SIG]) {
  const previos = ok(await servicio.from('recibos').select('id').gte('fecha_limite', `${m}-01`).lt('fecha_limite', `${desplazar(m, 1)}-01`))
  const pagos = ok(await servicio.from('pagos').select('id').gte('fecha', `${m}-01`).lt('fecha', `${desplazar(m, 1)}-01`))
  assert.equal(previos.length + pagos.length, 0, `${m} ya tiene datos en la instancia aislada; usar otro MES`)
}

const { c: asis } = await sesion('asistente')
const { c: ger, id: gerenteId } = await sesion('gerente')
// Destinatario sintético (dominio reservado .test): nunca una dirección real.
ok(await ger.from('preferencias').update({ correo_reportes: 'reportes-aislada@example.test' }).eq('id', true).select().single())

async function voucher() {
  const path = `${randomUUID()}.png`
  const bytes = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), randomBytes(64)])
  ok(await asis.storage.from('vouchers').upload(path, bytes, { contentType: 'image/png' }))
  return { path, hash: createHash('sha256').update(bytes).digest('hex') }
}
const recibo = async (letra, fecha, monto, empresa) => ok(await asis.from('recibos').insert({ tipo: 'Servicio', empresa, codigo: `PDF-${letra}-${sufijo}`, fecha_limite: fecha, monto }).select('id').single()).id
async function pagar(id, fecha, medio) {
  const v = await voucher()
  ok(await asis.rpc('registrar_pago', { p_recibo_id: id, p_interes: 0, p_fecha: fecha, p_medio: medio, p_comprobante_path: v.path, p_comprobante_hash: v.hash }))
  return ok(await asis.from('pagos').select('id').eq('recibo_id', id).is('anulado_en', null).single()).id
}

// Escenario conocido
const A = await recibo('A', `${MES}-05`, 100.10, 'Luz Sintética SAC')
const B = await recibo('B', `${MES}-25`, 250.00, 'Agua Ñandú EIRL')
await recibo('C', `${MES}-27`, 75.25, 'Internet Pendiente SA')                     // queda pendiente
const D = await recibo('D', `${MES}-12`, 40.00, 'Gas Corregido SRL')               // pago anulado por corrección
const E = await recibo('E', `${ANT}-28`, 60.00, 'Teléfono Mes Anterior SAC')       // vence el mes anterior, se paga en MES
await pagar(A, `${MES}-10`, 'Visa')
await pagar(B, `${MES}-20`, 'Transferencia')
await pagar(E, `${MES}-02`, 'Yape')
const pagoD = await pagar(D, `${MES}-15`, 'Efectivo')
const vD = await voucher()
ok(await asis.rpc('corregir_pago', { p_pago_id: pagoD, p_fecha: `${SIG}-03`, p_medio: 'Mastercard', p_comprobante_path: vD.path, p_comprobante_hash: vD.hash, p_motivo: 'Corrección sintética de prueba' }))
assert.equal(ok(await servicio.from('pagos').select('id').eq('id', pagoD).not('anulado_en', 'is', null)).length, 1, 'El pago original de D debe quedar anulado (no eliminado)')

// Envío por SMTP simulado + prevención de duplicados
const dir = `smtp-simulado-${sufijo}`
const transporte = crearTransporte({ REPORTE_SMTP: 'simulado', REPORTE_SMTP_DIR: dir })
const repo = crearRepositorio(servicio)
const solicitud = randomUUID()
const enviar = (s) => enviarReporte({ repo, transporte, remitente: 'reportes@pagos-castillo.local', mes: MES, origen: 'manual', solicitud: s, solicitadoPor: gerenteId })
const r1 = await enviar(solicitud)
assert.equal(r1.estado, 'enviado', JSON.stringify(r1))
assert.equal(r1.pagos, 3)
assert.equal(r1.total, 410.10)
const r2 = await enviar(solicitud)
assert.notEqual(r2.estado, 'enviado', 'La misma solicitud no debe enviarse dos veces')
const aut1 = await enviarReporte({ repo, transporte, remitente: 'reportes@pagos-castillo.local', mes: MES, origen: 'automatico' })
const aut2 = await enviarReporte({ repo, transporte, remitente: 'reportes@pagos-castillo.local', mes: MES, origen: 'automatico' })
assert.equal(aut2.estado, 'omitido', `El segundo envío automático del mismo mes debe omitirse: ${JSON.stringify(aut2)}`)
const registro = ok(await servicio.from('reportes_enviados').select('estado,origen,solicitud_id').eq('mes', MES))
assert.equal(registro.filter(x => x.origen === 'manual' && x.estado === 'enviado').length, 1)
assert.equal(registro.filter(x => x.origen === 'automatico' && x.estado === 'enviado').length, aut1.estado === 'enviado' ? 1 : 0)

// Contenido real del PDF
const archivo = readdirSync(dir).find(f => f.endsWith('.pdf'))
assert.equal(archivo, `reporte-pagos-castillo-${MES}.pdf`)
const pdf = readFileSync(`${dir}/${archivo}`)
assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-')
assert.ok(pdf.toString('latin1').trimEnd().endsWith('%%EOF'))
const crudo = pdf.toString('latin1')
const textos = [...crudo.matchAll(/\(((?:\\.|[^\\)])*)\) Tj/g)].map(m => m[1].replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\([\\()])/g, "$1"))
const texto = textos.join('\n')
const paginas = (crudo.match(/\/Type \/Page\b/g) || []).length
const incluye = (t) => assert.ok(texto.includes(t), `El PDF no contiene «${t}»`)
const excluye = (t) => assert.ok(!texto.includes(t), `El PDF no debería contener «${t}»`)
const [nombreMes, , anio] = nombreDelMes(MES).split(' ')
incluye(nombreMes); incluye(anio)
for (const e of ['Luz Sintética SAC', 'Agua Ñandú EIRL', 'Teléfono Mes Anterior SAC', 'Internet Pendiente SA', 'Gas Corregido SRL']) incluye(e)
for (const m of ['100.10', '250.00', '60.00', '410.10']) incluye(m)
for (const f of [`${MES}-10`, `${MES}-20`, `${MES}-02`]) incluye(dmy(f))
for (const m of ['Visa', 'Transferencia', 'Yape']) incluye(m)
excluye('Efectivo')                 // medio del pago anulado de D
excluye(dmy(`${MES}-15`))           // fecha del pago anulado de D
excluye(dmy(`${SIG}-03`))           // el pago corregido de D pertenece al mes siguiente
excluye('Mastercard')
incluye(`Página 1 de ${paginas}`)
mkdirSync('evidencias/etapa-3.4.C.3', { recursive: true })
copyFileSync(`${dir}/${archivo}`, `evidencias/etapa-3.4.C.3/${archivo}`)
console.log(JSON.stringify({ mes: MES, paginas, envioManual: r1.estado, mismaSolicitud: `${r2.estado}/${r2.codigo ?? ''}`, automatico1: aut1.estado, automatico2: `${aut2.estado}/${aut2.codigo}`, pagos: r1.pagos, total: r1.total, destinatario: r1.destinatario, bytes: pdf.length }, null, 2))
console.log('--- texto extraído del PDF ---\n' + texto)
