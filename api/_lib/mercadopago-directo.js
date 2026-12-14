const idValido = (id) => (typeof id === 'string' && /^[1-9]\d*$/.test(id)) || (Number.isSafeInteger(id) && id > 0)

export function identidadValida(t, p) {
  return idValido(p?.id) && idValido(p?.collector_id) && (!t.payment_id || String(p.id) === String(t.payment_id)) &&
    String(p.collector_id) === String(t.collector_esperado) && p.transaction_amount === Number(t.monto) &&
    p.currency_id === 'PEN' && p.external_reference === t.referencia_externa &&
    (t.entorno === 'produccion' ? p.live_mode === true : t.entorno === 'sandbox' && p.live_mode === false)
}

export function validarPago(t, p) {
  return identidadValida(t, p) && p.status === 'approved' && p.status_detail === 'accredited' && p.captured === true
}

const erroresConocidos = new Set(['bad_request','unauthorized','forbidden','not_found','too_many_requests','internal_error','idempotency_error'])
const codigoSeguro = valor => Number.isSafeInteger(valor) && valor >= 0 && valor <= 999999 ? valor : typeof valor === 'string' && /^\d{1,6}$/.test(valor) ? valor : erroresConocidos.has(valor) ? valor : null

export function crearMercadoPago({ accessToken, entorno = 'sandbox', fetchFn = fetch, registrarDiagnostico = dato => console.error('mercadopago_diagnostico', JSON.stringify(dato)) }) {
  const patron = entorno === 'sandbox' ? /^TEST-[A-Za-z0-9_-]+$/ : entorno === 'produccion' ? /^APP_USR-[A-Za-z0-9_-]+$/ : /$a/
  if (!patron.test(accessToken ?? '')) throw new Error('credencial_invalida')
  async function solicitar(path, method = 'GET', body, key, operacion = 'identidad') {
    const registrar = dato => { try { registrarDiagnostico(dato) } catch { /* El diagnóstico no altera la operación. */ } }
    let res
    try { res = await fetchFn(`https://api.mercadopago.com${path}`, {
      method, redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json', ...(key && { 'X-Idempotency-Key': key }) },
      ...(body && { body: JSON.stringify(body) }),
    }) } catch (error) {
      registrar({etapa:'comunicacion',operacion,clasificacion:error?.name === 'TimeoutError' || error?.name === 'AbortError' ? 'timeout' : 'comunicacion',http:null,codigo_mp:null,causas:[],request_id:null})
      throw new Error('error_comunicacion')
    }
    const cabecera = res.headers.get('x-request-id')
    const requestId = /^[a-f0-9-]{8,64}$/i.test(cabecera ?? '') ? cabecera : null
    let data
    try { data = await res.json() } catch {
      registrar({etapa:'lectura_respuesta',operacion,clasificacion:'respuesta_invalida',http:res.status,codigo_mp:null,causas:[],request_id:requestId})
      throw Object.assign(new Error('respuesta_invalida'), { requestId, http:res.status })
    }
    if (!res.ok) {
      const clasificacion = [401,403].includes(res.status) ? 'autenticacion' : [400,422].includes(res.status) ? 'validacion' : res.status === 429 ? 'limite' : 'proveedor'
      const causas = Array.isArray(data?.cause) ? data.cause.slice(0,10).map(c => codigoSeguro(c?.code)).filter(c => c !== null) : []
      registrar({etapa:'respuesta_http',operacion,clasificacion,http:res.status,codigo_mp:codigoSeguro(data?.error) ?? codigoSeguro(data?.code),causas,request_id:requestId})
      throw Object.assign(new Error('error_proveedor'), { requestId, http: res.status })
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      registrar({etapa:'lectura_respuesta',operacion,clasificacion:'respuesta_invalida',http:res.status,codigo_mp:null,causas:[],request_id:requestId})
      throw Object.assign(new Error('respuesta_invalida'), { requestId, http:res.status })
    }
    return { data, requestId }
  }
  async function identidad() {
    const { data } = await solicitar('/users/me')
    if (!idValido(data.id) || typeof data.site_id !== 'string') throw new Error('respuesta_invalida')
    return {id:String(data.id),site_id:data.site_id}
  }
  return {
    identidad,
    async cuenta(collector) {
      const data = await identidad()
      return data.id === String(collector) && data.site_id === 'MPE'
    },
    crear(body, key) { return solicitar('/v1/payments', 'POST', body, key, body?.capture === true ? 'pago_inmediato' : 'reserva') },
    consultar(id) { if (!idValido(id)) throw new Error('id_invalido'); return solicitar(`/v1/payments/${id}`, 'GET', undefined, undefined, 'consulta') },
    capturar(id, monto, key) { if (!idValido(id)) throw new Error('id_invalido'); return solicitar(`/v1/payments/${id}`, 'PUT', { capture: true, transaction_amount: Number(monto) }, key, 'captura') },
    cancelar(id, key) { if (!idValido(id)) throw new Error('id_invalido'); return solicitar(`/v1/payments/${id}`, 'PUT', { status: 'cancelled' }, key, 'cancelacion') },
    async buscar(ref) {
      const { data } = await solicitar(`/v1/payments/search?external_reference=${encodeURIComponent(ref)}`, 'GET', undefined, undefined, 'busqueda')
      if (!Array.isArray(data.results) || data.results.length !== 1 || data.paging?.total !== 1 || !idValido(data.results[0]?.id)) return null
      return String(data.results[0].id)
    },
  }
}
