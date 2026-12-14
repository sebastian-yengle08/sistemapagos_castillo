import { clienteServicio, verificarSesion } from './_lib/repositorio.js'
import { crearMercadoPago } from './_lib/mercadopago-directo.js'
import { crearServicioDirecto } from './_lib/pago-directo.js'

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CLAVES = ['SUPABASE_SERVICE_ROLE_KEY','VITE_SUPABASE_ANON_KEY','MP_RIOS_SANDBOX_ACCESS_TOKEN','MP_RIOS_PROVEEDOR_ID','MP_RIOS_SANDBOX_COLLECTOR_ID']
const token = req => /^Bearer\s+(.+)$/i.exec(String(req.headers?.authorization ?? ''))?.[1]
const solo = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every(k => keys.includes(k))
const mostrar = t => ({id:t.id,recibo_id:t.recibo_id,estado:t.estado,fase:t.directo_fase==='autorizada' && t.vence_en && Date.parse(t.vence_en)<=Date.now() ? 'vencida' : t.directo_fase,monto:t.monto,moneda:t.moneda,payment_id:t.payment_id,proveedor_estado:t.proveedor_estado,proveedor_detalle:t.proveedor_detalle,captured:t.captured,vence_en:t.vence_en,verificada_en:t.verificada_en,ultimos4:t.tarjeta_ultimos4})
function enviar(res, status, body) { res.statusCode=status; res.setHeader('Content-Type','application/json; charset=utf-8'); res.setHeader('Cache-Control','no-store'); res.end(JSON.stringify(body)) }
async function cuerpo(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  let s=''; for await (const part of req) { s+=part; if (s.length>8192) throw new Error('cuerpo_invalido') }
  return JSON.parse(s || '{}')
}
function tarjetaValida(t) {
  return solo(t,['token','installments','payment_method_id','issuer_id','payer']) &&
    typeof t.token === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(t.token) &&
    Number.isInteger(t.installments) && t.installments===1 &&
    typeof t.payment_method_id==='string' && /^[a-z0-9_]{1,40}$/.test(t.payment_method_id) &&
    (t.issuer_id === undefined || /^[0-9]{1,20}$/.test(String(t.issuer_id))) &&
    solo(t.payer,['email','identification']) && typeof t.payer.email==='string' && /^[^\s@]{1,100}@[^\s@]{1,100}$/.test(t.payer.email) &&
    (!t.payer.identification || (solo(t.payer.identification,['type','number']) && /^[A-Za-z]{1,10}$/.test(t.payer.identification.type) && /^[A-Za-z0-9]{1,20}$/.test(t.payer.identification.number)))
}
function configValida(env) {
  try {
    const u=new URL(env.SUPABASE_URL || env.VITE_SUPABASE_URL)
    return u.protocol==='http:' && ['127.0.0.1','localhost'].includes(u.hostname) && u.port==='55321' && !u.username && !u.password && u.pathname==='/' && !u.search && !u.hash &&
      CLAVES.every(k=>Boolean(env[k])) && UUID.test(env.MP_RIOS_PROVEEDOR_ID) && /^[1-9]\d{0,19}$/.test(env.MP_RIOS_SANDBOX_COLLECTOR_ID) && /^TEST-[A-Za-z0-9_-]+$/.test(env.MP_RIOS_SANDBOX_ACCESS_TOKEN)
  } catch { return false }
}
const resultado = ({data,error}) => { if (error) { const e=new Error('error_base'); e.codigo=/^[a-z_]{1,40}$/.test(error.message ?? '') ? error.message : 'error_base'; throw e } return data }
function crearRepositorio(db) {
  const rpc=async(nombre,args)=>resultado(await db.rpc(nombre,args))
  return {
    async categoria(recibo) { return resultado(await db.from('recibos').select('tipo').eq('id',recibo).maybeSingle())?.tipo },
    reservar:(recibo,proveedor,collector,actor)=>rpc('directo_reservar',{p_recibo:recibo,p_proveedor:proveedor,p_collector:collector,p_actor:actor}),
    iniciar:(id,tipo,actor)=>rpc('directo_iniciar',{p_id:id,p_tipo:tipo,p_actor:actor}),
    incierta:(id,key,error,request,actor)=>rpc('directo_incierta',{p_id:id,p_key:key,p_error:error,p_request:request ?? null,p_actor:actor}),
    observar:(id,key,request,collector,actor)=>rpc('directo_observar',{p_id:id,p_key:key,p_request:request,p_collector:collector,p_actor:actor}),
    guardarId:(id,key,paymentId,actor)=>rpc('directo_guardar_id',{p_id:id,p_key:key,p_payment_id:paymentId,p_actor:actor}),
    aplicar:(id,key,evidencia,actor)=>rpc('directo_aplicar',{p_id:id,p_key:key,p_evidencia:evidencia,p_actor:actor}),
    async leer(id) { return resultado(await db.from('transacciones_pago').select('*').eq('id',id).eq('pasarela','mercadopago_directo').maybeSingle()) },
    async porRecibo(recibo) { return resultado(await db.from('transacciones_pago').select('*').eq('pasarela','mercadopago_directo').eq('recibo_id',recibo).order('iniciada_en',{ascending:false}).limit(20)) },
    async listar(proveedor,collector) { return resultado(await db.from('transacciones_pago').select('*').eq('pasarela','mercadopago_directo').eq('proveedor_id',proveedor).eq('collector_esperado',collector).eq('entorno','sandbox').eq('directo_fase','autorizada').gt('vence_en',new Date().toISOString()).order('iniciada_en',{ascending:false}).limit(100)) },
  }
}
export function crearManejador({env=process.env,dependencias}={}) {
  return async (req,res) => {
    if (!configValida(env)) return enviar(res,503,{ok:false,codigo:'configuracion_invalida'})
    try {
      const v=await (dependencias?.verificar ?? (t=>verificarSesion(t,env)))(token(req))
      if (!v.ok) return enviar(res,v.codigo==='sin_acceso' ? 403 : 401,{ok:false,codigo:v.codigo==='sin_acceso' ? 'sin_acceso' : 'sin_sesion'})
      const repo=dependencias?.repo ?? crearRepositorio(clienteServicio(env))
      if (req.method==='GET') {
        const u=new URL(req.url ?? '/', 'http://localhost')
        const id=u.searchParams.get('id')
        const recibo=u.searchParams.get('reciboId')
        if ((id && !UUID.test(id)) || (recibo && (recibo.length>100 || id))) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
        const datos=id ? await repo.leer(id) : recibo ? await repo.porRecibo(recibo) : await repo.listar(env.MP_RIOS_PROVEEDOR_ID,env.MP_RIOS_SANDBOX_COLLECTOR_ID)
        if (id && !datos) return enviar(res,404,{ok:false,codigo:'no_encontrada'})
        return enviar(res,200,{ok:true,datos:Array.isArray(datos) ? datos.map(mostrar) : mostrar(datos)})
      }
      if (req.method!=='POST') return enviar(res,405,{ok:false,codigo:'metodo_invalido'})
      let b
      try { b=await cuerpo(req) } catch { return enviar(res,400,{ok:false,codigo:'solicitud_invalida'}) }
      if (!solo(b,['accion','reciboId','transaccionId','tarjeta']) || !['reservar','capturar','cancelar','conciliar'].includes(b.accion)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
      if ((b.accion==='reservar' && v.rol!=='gerente') || (b.accion==='capturar' && v.rol!=='asistente') || (b.accion==='cancelar' && v.rol!=='gerente')) return enviar(res,403,{ok:false,codigo:'rol_invalido'})
      if ((b.accion==='reservar' && (typeof b.reciboId!=='string' || b.reciboId.length>100 || !tarjetaValida(b.tarjeta) || b.transaccionId!==undefined)) ||
        (b.accion!=='reservar' && (!UUID.test(b.transaccionId ?? '') || b.reciboId!==undefined || b.tarjeta!==undefined)) ||
        (b.accion==='reservar' && !b.reciboId)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
      if (b.accion!=='conciliar' && env.DIRECT_PAYMENTS_ENABLED!=='true') return enviar(res,503,{ok:false,codigo:'pagos_directos_deshabilitados'})
      const servicio=dependencias?.servicio ? dependencias.servicio(repo) : crearServicioDirecto({repo,mp:dependencias?.mp ?? crearMercadoPago({accessToken:env.MP_RIOS_SANDBOX_ACCESS_TOKEN}),proveedor:env.MP_RIOS_PROVEEDOR_ID,collector:env.MP_RIOS_SANDBOX_COLLECTOR_ID})
      const datos=b.accion==='reservar' ? await servicio.reservar(b.reciboId,v.usuarioId,b.tarjeta) : b.accion==='conciliar' ? await servicio.conciliar(b.transaccionId,v.usuarioId) : await servicio.mutar(b.transaccionId,b.accion==='capturar' ? 'captura' : 'cancelacion',v.usuarioId)
      return enviar(res,200,{ok:true,datos:mostrar(datos)})
    } catch (e) {
      const permitidos=['resultado_incierto','collector_no_verificado','configuracion_invalida','operacion_no_disponible','obligacion_no_disponible','categoria_no_admitida','prestamo_no_admitido','proveedor_no_habilitado','pago_en_proceso','transaccion_inexistente','rol_invalido']
      const codigo=permitidos.includes(e.codigo) ? e.codigo : permitidos.includes(e.message) ? e.message : 'error_interno'
      return enviar(res,codigo==='resultado_incierto' ? 503 : codigo==='error_interno' ? 500 : 409,{ok:false,codigo})
    }
  }
}
export default crearManejador()
