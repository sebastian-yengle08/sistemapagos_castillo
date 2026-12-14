import { clienteServicio, verificarSesion } from './_lib/repositorio.js'
import { crearMercadoPago } from './_lib/mercadopago-directo.js'
import { crearServicioDirecto } from './_lib/pago-directo.js'

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const CLAVES = ['SUPABASE_SERVICE_ROLE_KEY','VITE_SUPABASE_ANON_KEY','MP_RIOS_PROVEEDOR_ID']
const token = req => /^Bearer\s+(.+)$/i.exec(String(req.headers?.authorization ?? ''))?.[1]
const solo = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) && Object.keys(obj).every(k => keys.includes(k))
const mostrar = t => ({id:t.id,recibo_id:t.recibo_id,estado:t.estado,fase:t.directo_fase==='autorizada' && t.vence_en && Date.parse(t.vence_en)<=Date.now() ? 'vencida' : t.directo_fase,monto:t.monto,moneda:t.moneda,payment_id:t.payment_id,proveedor_estado:t.proveedor_estado,proveedor_detalle:t.proveedor_detalle,captured:t.captured,vence_en:t.vence_en,verificada_en:t.verificada_en,ultimos4:t.tarjeta_ultimos4})
const mostrarSolicitud = s => ({id:s.id,recibo_id:s.recibo_id,monto:s.monto,estado:s.estado,transaccion_id:s.transaccion_id,creada_en:s.creada_en})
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
function configuracion(env) {
  try {
    const u=new URL(env.SUPABASE_URL || env.VITE_SUPABASE_URL)
    const entorno=env.DIRECT_PAYMENTS_MODE === undefined ? 'sandbox' : env.DIRECT_PAYMENTS_MODE
    if (!['sandbox','produccion'].includes(entorno)) return null
    const produccion=entorno==='produccion'
    const accessToken=env[produccion?'MP_RIOS_PRODUCTION_ACCESS_TOKEN':'MP_RIOS_SANDBOX_ACCESS_TOKEN']
    const collector=env[produccion?'MP_RIOS_PRODUCTION_COLLECTOR_ID':'MP_RIOS_SANDBOX_COLLECTOR_ID']
    const urlOk=produccion ? u.protocol==='https:' : u.protocol==='http:' && ['127.0.0.1','localhost'].includes(u.hostname) && u.port==='55321'
    const origenes=produccion ? (env.DIRECT_PAYMENTS_ALLOWED_ORIGINS || '').split(',').map(s=>s.trim()) : []
    const origenesOk=!produccion || (origenes.length>0 && origenes.every(s=>{try { const o=new URL(s); return o.protocol==='https:' && o.origin===s && !o.username && !o.password } catch {return false}}))
    if (!urlOk || u.username || u.password || u.pathname!=='/' || u.search || u.hash || !CLAVES.every(k=>Boolean(env[k])) || !UUID.test(env.MP_RIOS_PROVEEDOR_ID) || !/^[1-9]\d{0,19}$/.test(collector ?? '') || !(produccion ? /^APP_USR-[A-Za-z0-9_-]+$/ : /^TEST-[A-Za-z0-9_-]+$/).test(accessToken ?? '') || !origenesOk) return null
    if (produccion && (env.MP_RIOS_SANDBOX_ACCESS_TOKEN || env.MP_RIOS_SANDBOX_COLLECTOR_ID)) return null
    if (produccion && (!/^APP_USR-[A-Za-z0-9_-]+$/.test(env.VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY ?? '') || env.VITE_MP_RIOS_PROVEEDOR_ID !== env.MP_RIOS_PROVEEDOR_ID || env.VITE_MP_RIOS_SANDBOX_PUBLIC_KEY)) return null
    const limite=/^\d+(?:\.\d{1,2})?$/.test(env.DIRECT_PAYMENTS_MAX_AMOUNT_PEN ?? '') ? Number(env.DIRECT_PAYMENTS_MAX_AMOUNT_PEN) : NaN
    const minutos=/^[1-9]\d*$/.test(env.DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES ?? '') ? Number(env.DIRECT_PAYMENTS_MAX_RESERVATION_MINUTES) : NaN
    return {entorno,produccion,accessToken,collector,origenes,limite,minutos,limitesValidos:Number.isFinite(limite) && limite>0 && Number.isSafeInteger(Math.round(limite*100)) && Number.isSafeInteger(minutos) && minutos<=7200}
  } catch { return null }
}
const resultado = ({data,error}) => { if (error) { const e=new Error('error_base'); e.codigo=/^[a-z_]{1,40}$/.test(error.message ?? '') ? error.message : 'error_base'; throw e } return data }
function crearRepositorio(db) {
  const rpc=async(nombre,args)=>resultado(await db.rpc(nombre,args))
  return {
    async categoria(recibo) { return resultado(await db.from('recibos').select('tipo').eq('id',recibo).maybeSingle())?.tipo },
    reservar:(recibo,proveedor,collector,actor,entorno,limite,minutos)=>entorno==='produccion' ? rpc('directo_reservar_configurado',{p_recibo:recibo,p_proveedor:proveedor,p_collector:collector,p_actor:actor,p_entorno:entorno,p_limite:limite,p_minutos:minutos}) : rpc('directo_reservar',{p_recibo:recibo,p_proveedor:proveedor,p_collector:collector,p_actor:actor}),
    solicitar:(recibo,proveedor,collector,actor,entorno,limite)=>rpc('directo_solicitar',{p_recibo:recibo,p_proveedor:proveedor,p_collector:collector,p_actor:actor,p_entorno:entorno,p_limite:limite}),
    aprobar:(id,proveedor,collector,actor,entorno,limite)=>rpc('directo_aprobar_solicitud',{p_id:id,p_proveedor:proveedor,p_collector:collector,p_actor:actor,p_entorno:entorno,p_limite:limite}),
    rechazarSolicitud:(id,actor,proveedor,collector,entorno)=>rpc('directo_rechazar_solicitud',{p_id:id,p_actor:actor,p_proveedor:proveedor,p_collector:collector,p_entorno:entorno}),
    iniciar:(id,tipo,actor)=>rpc('directo_iniciar',{p_id:id,p_tipo:tipo,p_actor:actor}),
    incierta:(id,key,error,request,actor)=>rpc('directo_incierta',{p_id:id,p_key:key,p_error:error,p_request:request ?? null,p_actor:actor}),
    observar:(id,key,request,collector,actor)=>rpc('directo_observar',{p_id:id,p_key:key,p_request:request,p_collector:collector,p_actor:actor}),
    guardarId:(id,key,paymentId,actor)=>rpc('directo_guardar_id',{p_id:id,p_key:key,p_payment_id:paymentId,p_actor:actor}),
    aplicar:(id,key,evidencia,actor)=>rpc('directo_aplicar',{p_id:id,p_key:key,p_evidencia:evidencia,p_actor:actor}),
    async leer(id) { return resultado(await db.from('transacciones_pago').select('*').eq('id',id).eq('pasarela','mercadopago_directo').maybeSingle()) },
    async porRecibo(recibo) { return resultado(await db.from('transacciones_pago').select('*').eq('pasarela','mercadopago_directo').eq('recibo_id',recibo).order('iniciada_en',{ascending:false}).limit(20)) },
    async listar(proveedor,collector,entorno) { return resultado(await db.from('transacciones_pago').select('*').eq('pasarela','mercadopago_directo').eq('proveedor_id',proveedor).eq('collector_esperado',collector).eq('entorno',entorno).eq('directo_fase','autorizada').gt('vence_en',new Date().toISOString()).order('iniciada_en',{ascending:false}).limit(100)) },
    async solicitudes(proveedor,collector,entorno,recibo,actor) {
      const consulta=()=>{ let q=db.from('solicitudes_pago').select('*').eq('proveedor_id',proveedor).eq('collector_esperado',collector).eq('entorno',entorno); if (recibo) q=q.eq('recibo_id',recibo); if (actor) q=q.eq('solicitada_por',actor); return q }
      const abiertas=[]
      for (let inicio=0;;inicio+=100) {
        const pagina=resultado(await consulta().in('estado',['pendiente','procesando','incierta']).order('creada_en',{ascending:true}).order('id',{ascending:true}).range(inicio,inicio+99))
        abiertas.push(...pagina)
        if (pagina.length<100) break
      }
      const historial=resultado(await consulta().in('estado',['confirmada','rechazada','rechazada_pago','cancelada']).order('creada_en',{ascending:false}).limit(100))
      return [...abiertas,...historial]
    },
    async proveedor(id) { return resultado(await db.from('proveedores').select('id,nombre,activo').eq('id',id).maybeSingle()) },
  }
}
export function crearManejador({env=process.env,dependencias}={}) {
  return async (req,res) => {
    const config=configuracion(env)
    if (!config) return enviar(res,503,{ok:false,codigo:'configuracion_invalida'})
    if (config.produccion && ((req.headers?.origin && !config.origenes.includes(req.headers.origin)) || (req.method==='POST' && !config.origenes.includes(req.headers?.origin)))) return enviar(res,403,{ok:false,codigo:'origen_no_autorizado'})
    try {
      const v=await (dependencias?.verificar ?? (t=>verificarSesion(t,env)))(token(req))
      if (!v.ok) return enviar(res,v.codigo==='sin_acceso' ? 403 : 401,{ok:false,codigo:v.codigo==='sin_acceso' ? 'sin_acceso' : 'sin_sesion'})
      const repo=dependencias?.repo ?? crearRepositorio(clienteServicio(env))
      if (req.method==='GET') {
        const u=new URL(req.url ?? '/', 'http://localhost')
        if (u.searchParams.get('estado')==='1') {
          const activo=env.DIRECT_PAYMENTS_ENABLED==='true' && (!config.produccion || (env.DIRECT_PAYMENTS_PRODUCTION_CONFIRMED==='true' && config.limitesValidos))
          const inmediato=env.IMMEDIATE_PAYMENTS_ENABLED==='true' && Number.isFinite(config.limite) && config.limite>0 && (!config.produccion || (env.DIRECT_PAYMENTS_PRODUCTION_CONFIRMED==='true' && config.limitesValidos))
          const modalidad=env.IMMEDIATE_PAYMENTS_MODE==='true' || env.IMMEDIATE_PAYMENTS_ENABLED==='true'
          return enviar(res,200,{ok:true,datos:{entorno:config.entorno,reservas_habilitadas:activo && !modalidad,capturas_habilitadas:activo && !modalidad && (!config.produccion || env.DIRECT_PAYMENTS_CAPTURE_ENABLED==='true'),...(modalidad && {solicitudes_habilitadas:inmediato,modalidad_inmediata:true})}})
        }
        if (u.searchParams.get('solicitudes')==='1') {
          const recibo=u.searchParams.get('reciboId')
          if (v.rol!=='gerente' && (!recibo || recibo.length>100)) return enviar(res,403,{ok:false,codigo:'rol_invalido'})
          return enviar(res,200,{ok:true,datos:(await repo.solicitudes(env.MP_RIOS_PROVEEDOR_ID,config.collector,config.entorno,recibo,v.rol==='asistente' ? v.usuarioId : null)).map(mostrarSolicitud)})
        }
        if (u.searchParams.get('diagnostico')==='1') {
          if (v.rol!=='gerente') return enviar(res,403,{ok:false,codigo:'rol_invalido'})
          const proveedor=await repo.proveedor(env.MP_RIOS_PROVEEDOR_ID)
          const mp=dependencias?.mp ?? crearMercadoPago({accessToken:config.accessToken,entorno:config.entorno})
          const identidad=await mp.identidad()
          return enviar(res,200,{ok:true,datos:{entorno:config.entorno,credencial_valida:true,collector_observado:identidad.id,cuenta_coincide:identidad.id===config.collector && identidad.site_id==='MPE',proveedor_activo:Boolean(proveedor?.activo),proveedor_id:proveedor?.id ?? null,proveedor_nombre:proveedor?.nombre ?? null,limites_configurados:config.produccion ? config.limitesValidos : true,operacion_real_validada:false,modalidad_confirmada:false}})
        }
        const id=u.searchParams.get('id')
        const recibo=u.searchParams.get('reciboId')
        if ((id && !UUID.test(id)) || (recibo && (recibo.length>100 || id))) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
        const datos=id ? await repo.leer(id) : recibo ? await repo.porRecibo(recibo) : await repo.listar(env.MP_RIOS_PROVEEDOR_ID,config.collector,config.entorno)
        if (id && !datos) return enviar(res,404,{ok:false,codigo:'no_encontrada'})
        return enviar(res,200,{ok:true,datos:Array.isArray(datos) ? datos.map(mostrar) : mostrar(datos)})
      }
      if (req.method!=='POST') return enviar(res,405,{ok:false,codigo:'metodo_invalido'})
      let b
      try { b=await cuerpo(req) } catch { return enviar(res,400,{ok:false,codigo:'solicitud_invalida'}) }
      if (!solo(b,['accion','reciboId','transaccionId','tarjeta','consentimiento']) || !['reservar','capturar','cancelar','conciliar','solicitar','pagar_solicitud','rechazar_solicitud'].includes(b.accion)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
      if ((b.accion==='solicitar' && v.rol!=='asistente') || (['pagar_solicitud','rechazar_solicitud'].includes(b.accion) && v.rol!=='gerente')) return enviar(res,403,{ok:false,codigo:'rol_invalido'})
      if (['solicitar','pagar_solicitud','rechazar_solicitud'].includes(b.accion)) {
        if (b.accion==='solicitar' && (typeof b.reciboId!=='string' || !b.reciboId || b.reciboId.length>100 || Object.keys(b).length!==2)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
        if (b.accion==='rechazar_solicitud' && (!UUID.test(b.transaccionId ?? '') || Object.keys(b).length!==2)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
        if (b.accion==='pagar_solicitud' && (!UUID.test(b.transaccionId ?? '') || !tarjetaValida(b.tarjeta) || b.consentimiento!==true || Object.keys(b).length!==4)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
        if (b.accion!=='rechazar_solicitud' && (env.IMMEDIATE_PAYMENTS_ENABLED!=='true' || !Number.isFinite(config.limite) || config.limite<=0 || (config.produccion && (env.DIRECT_PAYMENTS_PRODUCTION_CONFIRMED!=='true' || !config.limitesValidos)))) return enviar(res,503,{ok:false,codigo:'pagos_directos_deshabilitados'})
        if (b.accion==='solicitar') return enviar(res,200,{ok:true,datos:mostrarSolicitud(await repo.solicitar(b.reciboId,env.MP_RIOS_PROVEEDOR_ID,config.collector,v.usuarioId,config.entorno,config.limite))})
        if (b.accion==='rechazar_solicitud') return enviar(res,200,{ok:true,datos:mostrarSolicitud(await repo.rechazarSolicitud(b.transaccionId,v.usuarioId,env.MP_RIOS_PROVEEDOR_ID,config.collector,config.entorno))})
        const servicio=dependencias?.servicio ? dependencias.servicio(repo) : crearServicioDirecto({repo,mp:dependencias?.mp ?? crearMercadoPago({accessToken:config.accessToken,entorno:config.entorno}),proveedor:env.MP_RIOS_PROVEEDOR_ID,collector:config.collector,entorno:config.entorno,limite:config.limite})
        return enviar(res,200,{ok:true,datos:mostrar(await servicio.pagarSolicitud(b.transaccionId,v.usuarioId,b.tarjeta))})
      }
      if ((b.accion==='reservar' && v.rol!=='gerente') || (b.accion==='capturar' && v.rol!=='asistente') || (b.accion==='cancelar' && v.rol!=='gerente')) return enviar(res,403,{ok:false,codigo:'rol_invalido'})
      if ((b.accion==='reservar' && (typeof b.reciboId!=='string' || b.reciboId.length>100 || !tarjetaValida(b.tarjeta) || b.transaccionId!==undefined)) ||
        (b.accion!=='reservar' && (!UUID.test(b.transaccionId ?? '') || b.reciboId!==undefined || b.tarjeta!==undefined)) ||
        (b.accion==='reservar' && !b.reciboId)) return enviar(res,400,{ok:false,codigo:'solicitud_invalida'})
      if (['reservar','capturar'].includes(b.accion) && (env.IMMEDIATE_PAYMENTS_MODE==='true' || env.IMMEDIATE_PAYMENTS_ENABLED==='true' || env.DIRECT_PAYMENTS_ENABLED!=='true' || (config.produccion && (env.DIRECT_PAYMENTS_PRODUCTION_CONFIRMED!=='true' || (b.accion==='capturar' && env.DIRECT_PAYMENTS_CAPTURE_ENABLED!=='true'))))) return enviar(res,503,{ok:false,codigo:'pagos_directos_deshabilitados'})
      if (config.produccion && ['reservar','capturar'].includes(b.accion) && !config.limitesValidos) return enviar(res,503,{ok:false,codigo:'configuracion_invalida'})
      const servicio=dependencias?.servicio ? dependencias.servicio(repo) : crearServicioDirecto({repo,mp:dependencias?.mp ?? crearMercadoPago({accessToken:config.accessToken,entorno:config.entorno}),proveedor:env.MP_RIOS_PROVEEDOR_ID,collector:config.collector,entorno:config.entorno,limite:config.limite,minutos:config.minutos})
      const datos=b.accion==='reservar' ? await servicio.reservar(b.reciboId,v.usuarioId,b.tarjeta) : b.accion==='conciliar' ? await servicio.conciliar(b.transaccionId,v.usuarioId) : await servicio.mutar(b.transaccionId,b.accion==='capturar' ? 'captura' : 'cancelacion',v.usuarioId)
      return enviar(res,200,{ok:true,datos:mostrar(datos)})
    } catch (e) {
      const permitidos=['resultado_incierto','collector_no_verificado','configuracion_invalida','limite_excedido','operacion_no_disponible','obligacion_no_disponible','categoria_no_admitida','prestamo_no_admitido','proveedor_no_habilitado','pago_en_proceso','transaccion_inexistente','rol_invalido']
      const codigo=permitidos.includes(e.codigo) ? e.codigo : permitidos.includes(e.message) ? e.message : 'error_interno'
      return enviar(res,codigo==='resultado_incierto' ? 503 : codigo==='error_interno' ? 500 : 409,{ok:false,codigo})
    }
  }
}
export default crearManejador()
