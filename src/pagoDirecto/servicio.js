// Capa única de acceso a /api/pago-directo (contrato de HANDOFF_3.4.B.md).
// Nunca interpreta un HTTP 200 como pago: devuelve los datos y la interfaz decide por `fase`.
// Ante una respuesta perdida o incierta, `recuperar*` consulta el estado persistido; jamás reintenta la mutación.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function crearServicioPagoDirecto({ obtenerToken, buscar = (...a) => fetch(...a), ruta = '/api/pago-directo' }) {
  const enCurso = new Set()

  async function solicitar(metodo, { query, cuerpo } = {}) {
    let token
    try { token = await obtenerToken() } catch { token = null }
    if (!token) return { ok: false, codigo: 'sin_sesion', http: 401, incierto: false }
    const url = query ? `${ruta}?${new URLSearchParams(query)}` : ruta
    let respuesta
    try {
      respuesta = await buscar(url, {
        method: metodo,
        cache: 'no-store',
        headers: { Authorization: `Bearer ${token}`, ...(cuerpo && { 'Content-Type': 'application/json' }) },
        ...(cuerpo && { body: JSON.stringify(cuerpo) }),
      })
    } catch {
      // Sin respuesta: en una escritura el resultado es desconocido.
      return { ok: false, codigo: 'sin_respuesta', http: 0, incierto: metodo === 'POST' }
    }
    let datos = null
    try { datos = await respuesta.json() } catch { datos = null }
    if (respuesta.ok && datos?.ok === true) return { ok: true, datos: datos.datos, http: respuesta.status }
    const codigo = typeof datos?.codigo === 'string' ? datos.codigo : respuesta.status >= 500 ? 'sin_respuesta' : 'error_interno'
    const bloqueado = respuesta.status === 503 && codigo === 'pagos_directos_deshabilitados'
    const incierto = !bloqueado && metodo === 'POST' && (codigo === 'resultado_incierto' || codigo === 'sin_respuesta' || respuesta.status >= 500 || datos === null)
    return { ok: false, codigo, http: respuesta.status, incierto }
  }

  // Evita dos solicitudes iguales simultáneas desde esta pestaña (doble clic, doble envío del Brick).
  async function unica(clave, fn) {
    if (enCurso.has(clave)) return { ok: false, codigo: 'en_curso', http: 0, incierto: false }
    enCurso.add(clave)
    try { return await fn() } finally { enCurso.delete(clave) }
  }

  const listar = () => solicitar('GET')
  const consultar = (id) => UUID.test(id ?? '') ? solicitar('GET', { query: { id } }) : Promise.resolve({ ok: false, codigo: 'solicitud_invalida', http: 400, incierto: false })
  const porRecibo = (reciboId) => typeof reciboId === 'string' && reciboId && reciboId.length <= 100 ? solicitar('GET', { query: { reciboId } }) : Promise.resolve({ ok: false, codigo: 'solicitud_invalida', http: 400, incierto: false })

  function mutar(accion, transaccionId) {
    if (!UUID.test(transaccionId ?? '')) return Promise.resolve({ ok: false, codigo: 'solicitud_invalida', http: 400, incierto: false })
    // Solo los campos del contrato: { accion, transaccionId }.
    return unica(`${accion}:${transaccionId}`, () => solicitar('POST', { cuerpo: { accion, transaccionId } }))
  }

  return {
    listar,
    listarSolicitudes: (reciboId) => solicitar('GET', { query: { solicitudes: '1', ...(reciboId && { reciboId }) } }),
    solicitarAutorizacion(reciboId) {
      if (typeof reciboId !== 'string' || !reciboId || reciboId.length > 100) return Promise.resolve({ ok: false, codigo: 'solicitud_invalida', http: 400, incierto: false })
      return unica(`solicitar:${reciboId}`, () => solicitar('POST', { cuerpo: { accion:'solicitar', reciboId } }))
    },
    rechazarSolicitud: (id) => mutar('rechazar_solicitud', id),
    pagarSolicitud(id, tarjeta) {
      if (!UUID.test(id ?? '') || !tarjeta) return Promise.resolve({ ok: false, codigo: 'solicitud_invalida', http: 400, incierto: false })
      return unica(`pagar:${id}`, () => solicitar('POST', { cuerpo: { accion:'pagar_solicitud', transaccionId:id, tarjeta, consentimiento:true } }))
    },
    estado: () => solicitar('GET', { query: { estado: '1' } }),
    consultar,
    porRecibo,
    /** tarjeta: objeto ya filtrado por construirTarjeta. El token vive solo en esta llamada. */
    reservar(reciboId, tarjeta) {
      if (typeof reciboId !== 'string' || !reciboId || reciboId.length > 100 || !tarjeta) return Promise.resolve({ ok: false, codigo: 'solicitud_invalida', http: 400, incierto: false })
      return unica(`reservar:${reciboId}`, () => solicitar('POST', { cuerpo: { accion: 'reservar', reciboId, tarjeta } }))
    },
    capturar: (id) => mutar('capturar', id),
    cancelar: (id) => mutar('cancelar', id),
    conciliar: (id) => mutar('conciliar', id),
    /** Estado persistido de una transacción conocida tras perder la respuesta. */
    async recuperarTransaccion(id) {
      const r = await consultar(id)
      return r.ok ? { ok: true, datos: r.datos, recuperado: true } : r
    },
    /** Última transacción directa del recibo (la reserva no devuelve ID si se perdió la respuesta). */
    async recuperarRecibo(reciboId) {
      const r = await porRecibo(reciboId)
      if (!r.ok) return r
      return Array.isArray(r.datos) && r.datos.length ? { ok: true, datos: r.datos[0], recuperado: true } : { ok: false, codigo: 'no_encontrada', http: 200, incierto: true }
    },
  }
}
