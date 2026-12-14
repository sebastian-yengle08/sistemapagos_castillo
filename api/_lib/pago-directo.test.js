import test from 'node:test'
import assert from 'node:assert/strict'
import { crearServicioDirecto } from './pago-directo.js'
import { crearMercadoPago } from './mercadopago-directo.js'

const base = {id:'t1',recibo_id:'r1',operacion_key:'key1',referencia_externa:'ref',collector_esperado:'456',monto:'5',payment_id:null,operacion_tipo:'reserva',entorno:'sandbox',vence_en:'2099-01-01T00:00:00Z'}
const autorizado = {id:'123',collector_id:'456',external_reference:'ref',transaction_amount:5,currency_id:'PEN',live_mode:false,status:'authorized',status_detail:'pending_capture',captured:false,date_created:'2026-12-11T00:00:00Z'}

test('errores HTTP y respuestas ambiguas mantienen la reserva incierta', async () => {
  for (const status of [400,401,403,422,429,500,200]) {
    let marcada=0, aplicada=0, posts=0
    const repo={categoria:async()=> 'Proveedor',reservar:async()=>({...base}),incierta:async()=>marcada++,aplicar:async()=>aplicada++}
    const mp=crearMercadoPago({accessToken:'TEST-falso',registrarDiagnostico:()=>{},fetchFn:async (_url,init)=>{if (init.method==='GET') return new Response(JSON.stringify({id:456,site_id:'MPE'})); posts++; return new Response(status===200?'invalido':'{}',{status})}})
    const servicio=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
    await assert.rejects(()=>servicio.reservar('r1','actor',{}),/resultado_incierto/)
    assert.equal(marcada,1); assert.equal(aplicada,0); assert.equal(posts,1)
  }
})

test('error 2072 en cobro inmediato mantiene el bloqueo y no reintenta el POST', async () => {
  let marcada=0, aplicada=0, posts=0, enviada
  const repo={aprobar:async()=>({...base}),incierta:async()=>marcada++,aplicar:async()=>aplicada++}
  const mp=crearMercadoPago({accessToken:'TEST-falso',registrarDiagnostico:()=>{throw Error('fallo de registro')},fetchFn:async (_url,init)=>{
    if (init.method==='GET') return new Response(JSON.stringify({id:456,site_id:'MPE'}))
    posts++
    enviada=init
    return new Response(JSON.stringify({error:'bad_request',cause:[{code:2072}]}),{status:400})
  }})
  const servicio=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(()=>servicio.pagarSolicitud('s1','actor',{}),/resultado_incierto/)
  assert.equal(marcada,1); assert.equal(aplicada,0); assert.equal(posts,1)
  assert.equal(enviada.headers['X-Idempotency-Key'],'key1')
  assert.equal(JSON.parse(enviada.body).capture,true)
})

test('rechazo definitivo solo se aplica después de consultar evidencia coincidente', async () => {
  const rechazado={...autorizado,status:'rejected',status_detail:'cc_rejected_other_reason',captured:false}
  let evidencia
  const repo={categoria:async()=> 'Proveedor',reservar:async()=>({...base}),guardarId:async()=>{},aplicar:async(_id,_key,e)=>{evidencia=e; return {directo_fase:'rechazada'}},incierta:async()=>{throw Error('inesperado')}}
  const mp={cuenta:async()=>true,crear:async()=>({data:rechazado}),consultar:async()=>({data:rechazado})}
  const resultado=await crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'}).reservar('r1','actor',{})
  assert.equal(resultado.directo_fase,'rechazada'); assert.equal(evidencia.status,'rejected'); assert.equal(evidencia.captured,false)
})

test('persiste la reserva e ID antes de consultar por ID', async () => {
  const pasos=[]
  const repo={categoria:async()=> 'Proveedor',reservar:async()=>{pasos.push('reserva');return {...base}},guardarId:async()=>pasos.push('id'),aplicar:async()=>{pasos.push('aplicar');return {...base,directo_fase:'autorizada'}},incierta:async()=>pasos.push('incierta')}
  const mp={cuenta:async()=>true,crear:async()=>{pasos.push('crear');return {data:autorizado}},consultar:async()=>{pasos.push('consultar');return {data:autorizado}}}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await s.reservar('r1','gerente',{})
  assert.deepEqual(pasos,['reserva','crear','id','consultar','aplicar'])
})

test('búsqueda vacía de resultado incierto conserva el bloqueo', async () => {
  let aplicado=0
  const repo={leer:async()=>({...base,estado:'incierta',proveedor_id:'p',entorno:'sandbox'}),aplicar:async()=>aplicado++,incierta:async()=>{}}
  const s=crearServicioDirecto({repo,mp:{cuenta:async()=>true,buscar:async()=>null},proveedor:'p',collector:'456'})
  const r=await s.conciliar('t1')
  assert.equal(r.estado,'incierta')
  assert.equal(aplicado,0)
})

test('una respuesta perdida con ID se concilia por consulta directa tras reinicio', async () => {
  const guardada={...base,payment_id:'123',estado:'incierta',proveedor_id:'p',entorno:'sandbox'}
  let busquedas=0, consultado=0, evidencia
  const repo={leer:async()=>guardada,aplicar:async(_id,_key,e)=>{evidencia=e;return {...guardada,directo_fase:'autorizada'}},incierta:async()=>{}}
  const mp={cuenta:async()=>true,buscar:async()=>busquedas++,consultar:async id=>{consultado++;assert.equal(id,'123');return {data:autorizado}}}
  const reiniciado=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  const salida=await reiniciado.conciliar('t1','gerente')
  assert.equal(salida.directo_fase,'autorizada')
  assert.equal(consultado,1)
  assert.equal(busquedas,0)
  assert.equal(evidencia.id,'123')
})

test('fallo al persistir el ID deja la operación bloqueada sin consultar ni repetir el POST', async () => {
  let mutaciones=0,marcada=0,consultas=0
  const repo={categoria:async()=> 'Proveedor',reservar:async()=>({...base}),guardarId:async()=>{throw Error('error_base')},incierta:async()=>marcada++}
  const mp={cuenta:async()=>true,crear:async()=>{mutaciones++;return {data:autorizado}},consultar:async()=>consultas++}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(()=>s.reservar('r1','gerente',{}),/resultado_incierto/)
  assert.equal(mutaciones,1)
  assert.equal(consultas,0)
  assert.equal(marcada,1)
})

test('identidad inválida en GET mantiene incierta la transacción', async () => {
  let aplicada=0,marcada=0
  const t={...base,payment_id:'123',estado:'incierta',proveedor_id:'p',entorno:'sandbox'}
  const repo={leer:async()=>t,aplicar:async()=>aplicada++,observar:async()=>{},incierta:async()=>marcada++}
  const mp={cuenta:async()=>true,consultar:async()=>({data:{...autorizado,collector_id:'999'}})}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(()=>s.conciliar('t1','gerente'),/resultado_incierto/)
  assert.equal(aplicada,0)
  assert.equal(marcada,1)
})

test('un candidato de búsqueda contradictorio no fija su ID ni desbloquea', async () => {
  let guardados=0, marcada=0
  const t={...base,estado:'incierta',proveedor_id:'p',entorno:'sandbox'}
  const repo={leer:async()=>t,guardarId:async()=>guardados++,incierta:async()=>marcada++}
  const mp={cuenta:async()=>true,buscar:async()=> '999',consultar:async()=>({data:{...autorizado,id:'999',external_reference:'otra'}})}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(()=>s.conciliar('t1','gerente'),/resultado_incierto/)
  assert.equal(guardados,0)
  assert.equal(marcada,1)
})

test('captura y cancelación consultan antes y después de la mutación', async () => {
  for (const tipo of ['captura','cancelacion']) {
    const pasos=[]
    const t={...base,estado:'procesando',directo_fase:'autorizada',payment_id:'123',proveedor_id:'p',entorno:'sandbox'}
    const final=tipo==='captura' ? {...autorizado,status:'approved',status_detail:'accredited',captured:true,date_approved:'2026-12-11T01:00:00Z'} : {...autorizado,status:'cancelled',status_detail:'by_collector'}
    const repo={categoria:async()=> 'Proveedor',leer:async()=>t,iniciar:async()=>{pasos.push('iniciar');return {...t,operacion_tipo:tipo}},aplicar:async(_id,_key,e)=>{pasos.push('aplicar');return e},incierta:async()=>pasos.push('incierta')}
    let n=0
    const mp={cuenta:async()=>true,consultar:async()=>{pasos.push('consultar');return {data:++n===1?autorizado:final}},capturar:async()=>{pasos.push('mutar');return {data:final}},cancelar:async()=>{pasos.push('mutar');return {data:final}}}
    const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
    const r=await s.mutar('t1',tipo,'actor')
    assert.deepEqual(pasos,['iniciar','consultar','mutar','consultar','aplicar'])
    assert.equal(r.status,final.status)
  }
})

test('conserva la evidencia sanitizada cuando el GET contradice el collector', async () => {
  const t={...base,payment_id:'123',estado:'incierta',proveedor_id:'p',entorno:'sandbox'}
  const observaciones=[]
  const repo={leer:async()=>t,observar:async(...args)=>observaciones.push(args),incierta:async()=>{}}
  const mp={cuenta:async()=>true,consultar:async()=>({data:{...autorizado,collector_id:999},requestId:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'})}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(()=>s.conciliar('t1','gerente'),/resultado_incierto/)
  assert.equal(observaciones[0][2],'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
  assert.equal(observaciones[0][3],'999')
})

test('conserva request ID de captura exitosa cuando el GET posterior falla', async () => {
  const t={...base,payment_id:'123',estado:'procesando',proveedor_id:'p',entorno:'sandbox'}
  const observaciones=[]
  let n=0
  const repo={categoria:async()=> 'Proveedor',leer:async()=>t,iniciar:async()=>({...t,operacion_tipo:'captura'}),observar:async(...x)=>observaciones.push(x),incierta:async()=>{}}
  const mp={cuenta:async()=>true,consultar:async()=>{if (++n===1) return {data:autorizado}; throw Error('timeout')},capturar:async()=>({data:autorizado,requestId:'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'})}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(()=>s.mutar('t1','captura','actor'),/resultado_incierto/)
  assert.equal(observaciones[0][2],'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee')
})

test('no captura si el límite interno vence durante el GET previo', async () => {
  const t={...base,estado:'procesando',directo_fase:'autorizada',payment_id:'123',proveedor_id:'p',entorno:'sandbox',vence_en:'2020-01-01T00:00:00Z'}
  let capturas=0, inciertas=0
  const repo={leer:async()=>t,categoria:async()=> 'Proveedor',iniciar:async()=>t,incierta:async()=>{inciertas++}}
  const mp={cuenta:async()=>true,consultar:async()=>({data:autorizado}),capturar:async()=>{capturas++}}
  const s=crearServicioDirecto({repo,mp,proveedor:'p',collector:'456'})
  await assert.rejects(s.mutar('t1','captura','actor'),/resultado_incierto/)
  assert.equal(capturas,0); assert.equal(inciertas,1)
})

test('aprobación inmediata consulta evidencia definitiva después del POST con captura', async () => {
  const pasos=[]
  const pago={...autorizado,status:'approved',status_detail:'accredited',captured:true,date_approved:'2026-12-11T01:00:00Z'}
  const repo={aprobar:async()=>{pasos.push('iniciar');return {...base,operacion_tipo:'captura'}},guardarId:async()=>pasos.push('guardar'),aplicar:async(_id,_key,e)=>{pasos.push('aplicar');return e},incierta:async()=>pasos.push('incierta')}
  const mp={cuenta:async()=>true,crear:async(cuerpo)=>{pasos.push('crear');assert.equal(cuerpo.capture,true);return {data:pago}},consultar:async()=>{pasos.push('consultar');return {data:pago}}}
  const resultado=await crearServicioDirecto({repo,mp,proveedor:'p',collector:'456',limite:100}).pagarSolicitud('t1','gerente',{token:'token',installments:1,payment_method_id:'visa',payer:{email:'test@example.test'}})
  assert.deepEqual(pasos,['iniciar','crear','guardar','consultar','aplicar'])
  assert.equal(resultado.status,'approved')
})

test('fallo de consulta después de pago inmediato conserva incertidumbre', async () => {
  let marcada=0, aplicada=0
  const pago={...autorizado,status:'approved',status_detail:'accredited',captured:true}
  const repo={aprobar:async()=>({...base,operacion_tipo:'captura'}),guardarId:async()=>{},aplicar:async()=>aplicada++,incierta:async()=>marcada++}
  const mp={cuenta:async()=>true,crear:async()=>({data:pago}),consultar:async()=>{throw Error('timeout')}}
  await assert.rejects(()=>crearServicioDirecto({repo,mp,proveedor:'p',collector:'456',limite:100}).pagarSolicitud('t1','gerente',{}),/resultado_incierto/)
  assert.equal(marcada,1)
  assert.equal(aplicada,0)
})
