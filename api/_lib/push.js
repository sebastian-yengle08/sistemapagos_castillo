// Avisos en el dispositivo (Web Push): validación de suscripciones, armado de los avisos del día y flujo de envío.
// Sin dependencias de red: el envío real (web-push) y la base (Supabase) se inyectan, así se prueba sin servicios.
// No importa ./reporte.js: arrastraría el generador de PDF a esta función.
const ZONA = 'America/Lima'

/** Fecha civil en Lima de un instante, como "aaaa-mm-dd" (misma regla que fechaLima del reporte). */
export function fechaLima(ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ahora)
}

/** Hora fija del aviso diario en Lima (decisión 3.3: una sola hora para todos; Vercel Hobby, un cron al día). */
export const HORA_AVISO = 9
/** Después de esta hora (Lima) no se envían avisos aunque alguien ejecute el endpoint: nada de avisos de noche. */
export const HORA_LIMITE = 22
/** Hasta este número de obligaciones del día, un aviso por obligación; con más, un solo resumen. */
export const MAX_INDIVIDUALES = 3
/** Dispositivos que se atienden a la vez. */
const EN_PARALELO = 5

// Servicios push de los navegadores. Solo a estos hosts se envían solicitudes: un endpoint arbitrario haría que el
// servidor contacte direcciones elegidas por el cliente (SSRF).
const HOSTS_PUSH = [
  /^fcm\.googleapis\.com$/,                 // Chrome, Edge en Android, Opera, Samsung Internet
  /^[a-z0-9-]+\.notify\.windows\.com$/,     // Edge en Windows (WNS)
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^web\.push\.apple\.com$/,                // Safari (macOS) e iOS/iPadOS con la app instalada
]

export const hostPushPermitido = (host) => HOSTS_PUSH.some((r) => r.test(String(host).toLowerCase()))

const B64URL = /^[A-Za-z0-9_-]+$/
const bytesB64url = (t) => Buffer.from(t, 'base64url')

/**
 * Valida la suscripción que envía el navegador (PushSubscription.toJSON()).
 * Devuelve { ok: true, endpoint, p256dh, auth } o { ok: false, codigo }.
 */
export function validarSuscripcion(s) {
  if (!s || typeof s !== 'object') return { ok: false, codigo: 'suscripcion_invalida' }
  const { endpoint, keys } = s
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return { ok: false, codigo: 'suscripcion_invalida' }
  let url
  try { url = new URL(endpoint) } catch { return { ok: false, codigo: 'suscripcion_invalida' } }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || url.href !== endpoint) {
    return { ok: false, codigo: 'suscripcion_invalida' }
  }
  if (!hostPushPermitido(url.hostname)) return { ok: false, codigo: 'servicio_no_admitido' }
  const p256dh = keys?.p256dh, auth = keys?.auth
  if (typeof p256dh !== 'string' || typeof auth !== 'string' || !B64URL.test(p256dh) || !B64URL.test(auth)) {
    return { ok: false, codigo: 'suscripcion_invalida' }
  }
  const clave = bytesB64url(p256dh), secreto = bytesB64url(auth)
  // Clave pública P-256 sin comprimir (65 bytes, empieza con 0x04) y secreto de autenticación de 16 bytes
  if (clave.length !== 65 || clave[0] !== 4 || secreto.length !== 16) return { ok: false, codigo: 'suscripcion_invalida' }
  return { ok: true, endpoint, p256dh, auth }
}

/** Endpoint enviado para consultar o quitar: mismo formato que una suscripción, sin las claves. */
export function endpointValido(endpoint) {
  if (typeof endpoint !== 'string' || endpoint.length > 1024) return false
  try {
    const u = new URL(endpoint)
    return u.protocol === 'https:' && u.href === endpoint && hostPushPermitido(u.hostname)
  } catch { return false }
}

/** Hora (0-23) en Lima de un instante. */
export function horaLima(ahora = new Date()) {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: ZONA, hour: '2-digit', hourCycle: 'h23' }).format(ahora))
}

/** Segundos hasta el fin del día en Lima (UTC−5 fijo): un aviso de "vence hoy" no debe llegar mañana. */
export function ttlHastaFinDelDia(ahora = new Date()) {
  const finUtc = Date.parse(`${fechaLima(ahora)}T23:59:59-05:00`)
  return Math.max(0, Math.floor((finUtc - ahora.getTime()) / 1000))
}

/**
 * Contenido de la notificación. Sin importes, empresas ni datos del pago: se ve en la pantalla de bloqueo.
 * La URL es una ruta interna; al abrirla la app pide ingresar si no hay sesión.
 */
export function cargaAviso({ evento, reciboId, cantidad, fecha }) {
  if (evento === 'vence_hoy') {
    return { tipo: evento, titulo: 'Vence hoy', texto: 'Una obligación vence hoy. Toca para revisarla.', url: `/recibos/${encodeURIComponent(reciboId)}`, tag: `vence-${fecha}-${reciboId}` }
  }
  return { tipo: evento, titulo: 'Vencen hoy', texto: `${cantidad} obligaciones vencen hoy. Toca para revisarlas.`, url: '/deudas', tag: `vence-${fecha}` }
}

export const CARGA_PRUEBA = { tipo: 'prueba', titulo: 'Avisos activados', texto: 'Este dispositivo recibirá los avisos de vencimiento.', url: '/configuracion', tag: 'prueba' }

/** Agrupa las filas de avisos_push_del_dia por dispositivo y decide los avisos a enviar a cada uno. */
export function armarAvisos(filas, fecha) {
  const porDispositivo = new Map()
  for (const f of filas) {
    if (!porDispositivo.has(f.suscripcion_id)) {
      porDispositivo.set(f.suscripcion_id, {
        suscripcion: { id: f.suscripcion_id, usuarioId: f.usuario_id, endpoint: f.endpoint, keys: { p256dh: f.p256dh, auth: f.auth } },
        recibos: [],
      })
    }
    const d = porDispositivo.get(f.suscripcion_id)
    if (!d.recibos.includes(f.recibo_id)) d.recibos.push(f.recibo_id)
  }
  return [...porDispositivo.values()].map(({ suscripcion, recibos }) => ({
    suscripcion,
    avisos: recibos.map((reciboId) => ({ evento: 'vence_hoy', reciboId, carga: cargaAviso({ evento: 'vence_hoy', reciboId, fecha }) })),
  }))
}

const SIN_CONEXION = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'CERT_HAS_EXPIRED'])

/**
 * Traduce un error de web-push. estado: 'expirada' | 'fallido' | 'incierto'; reintentar: vale la pena repetir ya.
 * Solo códigos cortos: nunca el endpoint ni la respuesta completa del servicio.
 */
export function clasificarErrorPush(e) {
  const s = Number(e?.statusCode)
  if (s === 404 || s === 410) return { estado: 'expirada', codigo: `push_${s}`, reintentar: false }
  if (s === 401 || s === 403) return { estado: 'fallido', codigo: 'vapid_rechazada', reintentar: false }
  if (s === 429 || (s >= 500 && s <= 599)) return { estado: 'fallido', codigo: `push_${s}`, reintentar: true }
  if (s >= 400 && s <= 499) return { estado: 'fallido', codigo: `push_${s}`, reintentar: false }
  if (SIN_CONEXION.has(e?.code)) return { estado: 'fallido', codigo: String(e.code).toLowerCase().slice(0, 40), reintentar: true }
  // Conexión cortada o tiempo agotado: el servicio pudo haber recibido el mensaje
  return { estado: 'incierto', codigo: 'sin_respuesta', reintentar: false }
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

/** Envía con un reintento inmediato ante errores transitorios. Devuelve { estado, codigo }. */
export async function enviarConReintento(emisor, suscripcion, carga, opciones, { pausa = 1500 } = {}) {
  for (let intento = 1; ; intento++) {
    try {
      await emisor.enviar(suscripcion, carga, opciones)
      return { estado: 'enviado', codigo: null }
    } catch (e) {
      const c = clasificarErrorPush(e)
      if (!c.reintentar || intento >= 2) return { estado: c.estado, codigo: c.codigo }
      await esperar(pausa)
    }
  }
}

/** Ejecuta tareas con un máximo de N a la vez. */
async function enLotes(items, n, fn) {
  const resultados = []
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; resultados[k] = await fn(items[k]) }
  }))
  return resultados
}

/**
 * Envío diario. repo: { notificacionesActivas, avisosDelDia, reservar, finalizar }; emisor: { enviar }.
 * Devuelve un resumen con cantidades (sin datos personales).
 */
export async function enviarAvisosDelDia({ repo, emisor, ahora = new Date(), log = () => {}, pausa, suscripcionId, reciboId }) {
  const fecha = fechaLima(ahora)
  const hora = horaLima(ahora)
  if (!suscripcionId && !reciboId && hora < HORA_AVISO) return { estado: 'omitido', codigo: 'antes_de_hora', fecha }
  if (!suscripcionId && !reciboId && hora >= HORA_LIMITE) return { estado: 'omitido', codigo: 'fuera_de_horario', fecha }
  if (!(await repo.notificacionesActivas())) return { estado: 'omitido', codigo: 'avisos_desactivados', fecha }

  const dispositivos = armarAvisos((await repo.avisosDelDia(fecha)).filter(f => (!suscripcionId || f.suscripcion_id === suscripcionId) && (!reciboId || f.recibo_id === reciboId)), fecha)
  const r = { estado: 'completado', fecha, dispositivos: dispositivos.length, avisos: 0, enviados: 0, repetidos: 0, fallidos: 0, expiradas: 0, inciertos: 0 }
  const ttl = ttlHastaFinDelDia(ahora)

  await enLotes(dispositivos, EN_PARALELO, async ({ suscripcion, avisos }) => {
    const lotes = avisos.length > MAX_INDIVIDUALES ? [avisos.map(a => a.reciboId)] : avisos.map(a => [a.reciboId])
    for (const recibos of lotes) {
      r.avisos++
      let reserva
      try {
        reserva = await repo.reservarCron(suscripcion.id, suscripcion.usuarioId, fecha, recibos)
      } catch (e) {
        log('reserva', e?.codigo ?? 'error'); r.fallidos++; continue
      }
      if (!reserva?.reservados?.length) { r.repetidos++; continue }
      const seleccion = reserva.reservados
      const carga = cargaAviso(seleccion.length === 1 ? { evento: 'vence_hoy', reciboId: seleccion[0], fecha } : { evento: 'vence_hoy_resumen', cantidad: seleccion.length, fecha })
      const res = await enviarConReintento(emisor, suscripcion, carga, { TTL: ttl, urgency: 'high' }, { pausa })
      try {
        await repo.finalizarLote(reserva.grupo, suscripcion.usuarioId, res.estado, res.codigo)
      } catch (e) {
        log('finalizar', e?.codigo ?? 'error')
        r.fallidos++
      }
      if (res.estado === 'enviado') r.enviados++
      else if (res.estado === 'expirada') { r.expiradas++; log('envio', res.codigo); return } // el dispositivo ya no existe
      else if (res.estado === 'incierto') { r.inciertos++; log('envio', res.codigo) }
      else { r.fallidos++; log('envio', res.codigo) }
    }
  })
  return r
}

/** Ventana (hora de Lima, [desde, hasta)) y paso del aviso repetido. Debe coincidir con 00021/00022 (reservar_repeticion_push y el job de pg_cron). */
export const REPETIR_DESDE = 18
export const REPETIR_HASTA = 23
export const BLOQUE_MIN = 10
/** Un aviso repetido que no llegó en 9 minutos ya no sirve: el siguiente lo reemplaza. */
const TTL_REPETIDO = 9 * 60

export const enVentanaRepeticion = (ahora = new Date()) => { const h = horaLima(ahora); return h >= REPETIR_DESDE && h < REPETIR_HASTA }

/** Inicio (ISO UTC) del bloque de 10 minutos al que pertenece el instante. Lima es UTC−5 fijo: los bloques coinciden. */
export const bloqueDe = (ahora = new Date()) => new Date(Math.floor(ahora.getTime() / (BLOQUE_MIN * 60000)) * BLOQUE_MIN * 60000).toISOString()

/**
 * Aviso repetido: cada 10 minutos, dentro de la ventana, avisa de las obligaciones que vencen hoy y siguen sin pagarse
 * (al pagarse o cancelarse dejan de salir solas). Un envío por dispositivo, obligación y bloque (push_repeticiones).
 * Independiente del aviso diario. repo: { notificacionesActivas, avisosDelDia, reservarRepeticion, finalizarRepeticion }.
 */
export async function repetirAvisos({ repo, emisor, ahora = new Date(), log = () => {}, pausa }) {
  const fecha = fechaLima(ahora)
  if (!enVentanaRepeticion(ahora)) return { estado: 'omitido', codigo: 'fuera_de_ventana', fecha }
  if (!(await repo.notificacionesActivas())) return { estado: 'omitido', codigo: 'avisos_desactivados', fecha }

  const bloque = bloqueDe(ahora)
  const dispositivos = armarAvisos(await repo.avisosDelDia(fecha), fecha)
  const r = { estado: 'completado', fecha, bloque, dispositivos: dispositivos.length, avisos: 0, enviados: 0, repetidos: 0, fallidos: 0, expiradas: 0, inciertos: 0 }
  const ttl = Math.min(TTL_REPETIDO, ttlHastaFinDelDia(ahora))

  await enLotes(dispositivos, EN_PARALELO, async ({ suscripcion, avisos }) => {
    const lotes = avisos.length > MAX_INDIVIDUALES ? [avisos.map(a => a.reciboId)] : avisos.map(a => [a.reciboId])
    for (const recibos of lotes) {
      r.avisos++
      let reserva
      try {
        reserva = await repo.reservarRepeticion(suscripcion.id, suscripcion.usuarioId, bloque, recibos)
      } catch (e) {
        log('reserva', e?.codigo ?? 'error'); r.fallidos++; continue
      }
      if (!reserva?.reservados?.length) { r.repetidos++; continue }
      const sel = reserva.reservados
      const carga = { ...cargaAviso(sel.length === 1 ? { evento: 'vence_hoy', reciboId: sel[0], fecha } : { evento: 'vence_hoy_resumen', cantidad: sel.length, fecha }), repetir: true }
      const res = await enviarConReintento(emisor, suscripcion, carga, { TTL: ttl, urgency: 'high' }, { pausa })
      try {
        await repo.finalizarRepeticion(reserva.grupo, suscripcion.usuarioId, res.estado, res.codigo)
      } catch (e) {
        log('finalizar', e?.codigo ?? 'error'); r.fallidos++
      }
      if (res.estado === 'enviado') r.enviados++
      else if (res.estado === 'expirada') { r.expiradas++; log('envio', res.codigo); return }
      else if (res.estado === 'incierto') { r.inciertos++; log('envio', res.codigo) }
      else { r.fallidos++; log('envio', res.codigo) }
    }
  })
  return r
}
