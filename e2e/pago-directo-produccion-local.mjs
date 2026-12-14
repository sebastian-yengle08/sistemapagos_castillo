// Prueba manual focalizada: solo Supabase local real; Mercado Pago simulado en memoria.
// Ejecutar con las claves locales en variables de entorno y .env.test.local preparado.
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { leerVariables, validarCuenta } from '../supabase/setup.local.lib.mjs'
import { crearManejador } from '../api/pago-directo.js'

const url = 'http://127.0.0.1:55321'
assert.equal(process.env.LOCAL_TEST_API_URL, url)
assert.equal(process.env.LOCAL_TEST_DB_URL, 'postgresql://127.0.0.1:55322/postgres')
const anon = process.env.LOCAL_TEST_ANON_KEY, service = process.env.LOCAL_TEST_SERVICE_KEY
assert.ok(anon && service, 'Se requieren las claves de la instancia local')
const originalFetch = globalThis.fetch
globalThis.fetch = (input, init) => {
  const destino = new URL(typeof input === 'string' ? input : input.url)
  if (destino.origin !== url) throw new Error('Red externa bloqueada por la prueba')
  return originalFetch(input, init)
}
const config = {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}}
const admin = createClient(url, service, config)
const vars = leerVariables('.env.test.local')
const usuarios = {}
for (const rol of ['gerente','asistente']) {
  const email = vars[`${rol.toUpperCase()}_EMAIL`]
  validarCuenta(email, vars.CLAVE_SINTETICA, rol)
  const cliente = createClient(url, anon, config)
  const {data,error} = await cliente.auth.signInWithPassword({email,password:vars.CLAVE_SINTETICA})
  if (error) throw error
  usuarios[rol] = data.session.access_token
}
const tomar = ({data,error}) => { if (error) throw new Error(`${error.message} (${error.code ?? ''})`); return data }

const proveedor = randomUUID(), sufijo = randomUUID().slice(0,8)
tomar(await admin.from('proveedores').insert({id:proveedor,nombre:`Prueba producción simulada ${sufijo}`,destino:'Otro'}))
const fecha = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
async function recibo(tipo) {
  return tomar(await admin.from('recibos').insert({tipo,empresa:`Prueba producción simulada ${sufijo}`,codigo:`T-${randomUUID().slice(0,8)}`,fecha_limite:fecha,monto:5,proveedor_id:proveedor}).select().single())
}
const cuenta = {valida:true}, pagosMp = new Map(), llamadas = [], fallas = {}
const mp = {
  async cuenta(collector) { llamadas.push('cuenta'); return cuenta.valida && collector === '456' },
  async crear(body) { llamadas.push('crear'); const id=String(BigInt('8'+randomBytes(7).toString('hex').replace(/[a-f]/g,'5'))); const p={id,collector_id:'456',external_reference:body.external_reference,transaction_amount:body.transaction_amount,currency_id:'PEN',live_mode:true,status:'authorized',status_detail:'pending_capture',captured:false,date_created:new Date().toISOString(),card:{last_four_digits:'0004'}}; pagosMp.set(id,p); return {data:{...p}} },
  async consultar(id) { llamadas.push('consultar'); const p=pagosMp.get(String(id)); assert.ok(p); return {data:{...p}} },
  async capturar(id) { llamadas.push('capturar'); if (fallas.capturaPendiente) throw Error('timeout'); const p=pagosMp.get(String(id)); Object.assign(p,{status:'approved',status_detail:'accredited',captured:true,date_approved:new Date().toISOString()}); if(fallas.perderCaptura) throw Error('timeout'); return {data:{...p}} },
  async cancelar(id) { llamadas.push('cancelar'); const p=pagosMp.get(String(id)); Object.assign(p,{status:'cancelled',status_detail:'by_collector'}); return {data:{...p}} },
  async buscar(ref) { llamadas.push('buscar'); return [...pagosMp.values()].find(p=>p.external_reference===ref)?.id ?? null },
}

const origin = 'https://pagos.example.test'
const simulada = 'https://supabase.example.test'
const fetchLocal = globalThis.fetch
globalThis.fetch = (input, init) => {
  const destino = new URL(typeof input === 'string' ? input : input.url)
  if (destino.origin === simulada) return fetchLocal(url + destino.pathname + destino.search, init)
  return fetchLocal(input, init)
}
mp.identidad = async () => ({id:'456',site_id:'MPE'})
const env = {
  SUPABASE_URL:simulada,VITE_SUPABASE_ANON_KEY:anon,SUPABASE_SERVICE_ROLE_KEY:service,
  DIRECT_PAYMENTS_MODE:'produccion',DIRECT_PAYMENTS_ALLOWED_ORIGINS:origin,
  DIRECT_PAYMENTS_ENABLED:'true',DIRECT_PAYMENTS_PRODUCTION_CONFIRMED:'true',
  DIRECT_PAYMENTS_CAPTURE_ENABLED:'true',DIRECT_PAYMENTS_MAX_AMOUNT_PEN:'5',
  DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES:'60',MP_RIOS_PRODUCTION_ACCESS_TOKEN:'APP_USR-local',
  MP_RIOS_PRODUCTION_COLLECTOR_ID:'456',MP_RIOS_PROVEEDOR_ID:proveedor,
  VITE_MP_RIOS_PROVEEDOR_ID:proveedor,VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY:'APP_USR-local-publica',
}
const tarjeta = {token:'sintetico',installments:1,payment_method_id:'visa',payer:{email:'test@example.test'}}
async function pedir(rol, body, {config=env, origen=origin, query=''}={}) {
  const res={setHeader(){},end(v){this.body=JSON.parse(v)}}
  await crearManejador({env:config,dependencias:{mp}})({
    method:body?'POST':'GET',url:'/api/pago-directo'+query,
    headers:{origin:origen,authorization:'Bearer '+usuarios[rol]},body,
  },res)
  return res.body
}
const reservar = (r, opciones) => pedir('gerente',{accion:'reservar',reciboId:r.id,tarjeta},opciones)
const operar = (rol, accion, id, opciones) => pedir(rol,{accion,transaccionId:id},opciones)
const apagar = {config:{...env,DIRECT_PAYMENTS_ENABLED:undefined}}
const diagnostico = await pedir('gerente',null,{query:'?diagnostico=1'})
assert.equal(diagnostico.datos.cuenta_coincide,true)
assert.equal(diagnostico.datos.proveedor_id,proveedor)
const r = await recibo('Proveedor')
assert.equal((await reservar(r,apagar)).codigo,'pagos_directos_deshabilitados')
assert.equal((await reservar(r,{origen:'https://otro.example.test'})).codigo,'origen_no_autorizado')
assert.equal((await reservar(r,{config:{...env,MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-local'}})).codigo,'configuracion_invalida')
assert.equal((await reservar(r,{config:{...env,DIRECT_PAYMENTS_MAX_AMOUNT_PEN:'4.99'}})).codigo,'limite_excedido')
cuenta.valida=false
assert.equal((await reservar(r)).codigo,'collector_no_verificado')
cuenta.valida=true
const otro = randomUUID()
assert.equal((await reservar(r,{config:{...env,MP_RIOS_PROVEEDOR_ID:otro,VITE_MP_RIOS_PROVEEDOR_ID:otro}})).codigo,'proveedor_no_habilitado')
assert.equal(llamadas.includes('crear'),false)
const aut = (await reservar(r)).datos
assert.equal(aut.fase,'autorizada')
assert.equal(tomar(await admin.from('transacciones_pago').select('entorno').eq('id',aut.id).single()).entorno,'produccion')
const sandbox={...env,SUPABASE_URL:url,DIRECT_PAYMENTS_MODE:'sandbox',MP_RIOS_SANDBOX_COLLECTOR_ID:'456',MP_RIOS_SANDBOX_ACCESS_TOKEN:'TEST-local'}
assert.equal((await operar('gerente','cancelar',aut.id,{config:sandbox})).codigo,'configuracion_invalida')
assert.equal((await pedir('gerente',null,{config:sandbox})).datos.some(t=>t.id===aut.id),false)
assert.equal((await operar('gerente','capturar',aut.id)).codigo,'rol_invalido')
assert.equal((await operar('asistente','capturar',aut.id,apagar)).codigo,'pagos_directos_deshabilitados')
fallas.perderCaptura=true
assert.equal((await operar('asistente','capturar',aut.id)).codigo,'resultado_incierto')
assert.equal((await operar('asistente','conciliar',aut.id,apagar)).datos.fase,'confirmada')
assert.equal((await operar('asistente','conciliar',aut.id,apagar)).datos.fase,'confirmada')
assert.equal(tomar(await admin.from('pagos').select('id').eq('recibo_id',r.id).is('anulado_en',null)).length,1)
fallas.capturaPendiente=true
const pendiente = (await reservar(await recibo('Proveedor'))).datos
assert.equal((await operar('asistente','capturar',pendiente.id)).codigo,'resultado_incierto')
assert.equal((await operar('asistente','conciliar',pendiente.id,apagar)).datos.fase,'incierta')
assert.equal((await operar('gerente','cancelar',pendiente.id,apagar)).codigo,'operacion_no_disponible')
assert.equal((await operar('asistente','capturar',pendiente.id)).codigo,'operacion_no_disponible')
const segunda = (await reservar(await recibo('Proveedor'))).datos
assert.equal((await operar('gerente','cancelar',segunda.id,apagar)).datos.fase,'cancelada')
console.log('Producción simulada con Auth, PostgREST y PostgreSQL locales: diagnóstico, límites, roles, reserva, separación, captura incierta, conciliación única y cancelación con interruptor apagado OK')
