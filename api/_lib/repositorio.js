// Acceso a Supabase del reporte mensual. Solo en el servidor: usa la llave de servicio, que nunca llega al navegador.
import { createClient } from '@supabase/supabase-js'

const opciones = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }

export const urlSupabase = (env = process.env) => env.SUPABASE_URL || env.VITE_SUPABASE_URL
export const clienteServicio = (env = process.env) => createClient(urlSupabase(env), env.SUPABASE_SERVICE_ROLE_KEY, opciones)

/** Error con un código corto (el `message` de las funciones SQL) y sin detalles internos. */
function errorDe(error) {
  const e = new Error(error?.message ?? 'error')
  e.codigo = /^[a-z_]{3,40}$/.test(error?.message ?? '') ? error.message : 'error_base'
  return e
}
const resultado = ({ data, error }) => { if (error) throw errorDe(error); return data }

async function leerTabla(db, tabla, columnas) {
  const filas = []
  for (let desde = 0; ; desde += 1000) {
    const lote = resultado(await db.from(tabla).select(columnas).order('id').range(desde, desde + 999))
    filas.push(...lote)
    if (lote.length < 1000) return filas
  }
}

export function crearRepositorio(db) {
  return {
    async reservar({ mes, origen, solicitud, solicitadoPor }) {
      const filas = resultado(await db.rpc('reservar_reporte', { p_mes: mes, p_origen: origen, p_solicitud: solicitud, p_solicitado_por: solicitadoPor }))
      const fila = Array.isArray(filas) ? filas[0] : filas
      if (!fila?.id) throw errorDe({ message: 'reserva_no_disponible' })
      return fila
    },
    async marcarInicioSmtp(id) { resultado(await db.rpc('marcar_inicio_smtp', { p_id: id })) },
    async finalizar(id, r) {
      resultado(await db.rpc('finalizar_reporte', {
        p_id: id, p_estado: r.estado, p_pagos: r.pagos ?? 0, p_total: r.total ?? 0,
        p_destinatario: r.destinatario ?? null, p_mensaje_id: r.mensajeId ?? null, p_error: r.error ?? null,
      }))
    },
    async leerDatos() {
      const [recibos, pagos, transacciones] = await Promise.all([
        leerTabla(db, 'recibos', 'id,tipo,empresa,codigo,fecha_limite,monto,igv,estado,concepto,proveedor_id,titular,prestamo_id,cuota,creado_en,version,cancelado_en'),
        leerTabla(db, 'pagos', 'id,recibo_id,monto,interes,fecha,medio,origen,comprobante_path,comprobante_hash,transaccion_id,anulado_en'),
        leerTabla(db, 'transacciones_pago', 'id,recibo_id,estado'),
      ])
      return { recibos, pagos, transacciones }
    },
    async leerDestinatario() {
      const filas = resultado(await db.from('preferencias').select('correo_reportes').eq('id', true).limit(1))
      return filas[0]?.correo_reportes ?? null
    },
  }
}

/**
 * Valida en el servidor la sesión del usuario y su rol VIGENTE en la base (rol_actual lee auth.users en cada llamada).
 * No se confía en ningún rol que envíe el cliente ni en el rol que viaja dentro del JWT.
 * Devuelve { ok: true, usuarioId, rol } (gerente | asistente) o { ok: false, codigo: 'sin_sesion' | 'sin_acceso' }.
 */
export async function verificarSesion(token, env = process.env) {
  if (!token) return { ok: false, codigo: 'sin_sesion' }
  const db = createClient(urlSupabase(env), env.VITE_SUPABASE_ANON_KEY, { ...opciones, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: usuario, error } = await db.auth.getUser(token)
  if (error || !usuario?.user?.id) return { ok: false, codigo: 'sin_sesion' }
  const { data: rol, error: errorRol } = await db.rpc('rol_actual')
  if (errorRol) return { ok: false, codigo: 'sin_sesion' }
  if (rol !== 'gerente' && rol !== 'asistente') return { ok: false, codigo: 'sin_acceso' }
  return { ok: true, usuarioId: usuario.user.id, rol }
}

export async function verificarGerente(token, env = process.env) {
  const v = await verificarSesion(token, env)
  if (!v.ok) return v.codigo === 'sin_acceso' ? { ok: false, codigo: 'solo_gerente' } : v
  if (v.rol !== 'gerente') return { ok: false, codigo: 'solo_gerente' }
  return { ok: true, usuarioId: v.usuarioId }
}

/** Avisos push: todas las operaciones pasan por funciones de la migración 11 (solo service_role). */
export function crearRepositorioPush(db) {
  const uno = (filas) => (Array.isArray(filas) ? filas[0] : filas)
  return {
    async registrar(usuarioId, s) {
      return resultado(await db.rpc('registrar_suscripcion_push', { p_usuario: usuarioId, p_endpoint: s.endpoint, p_p256dh: s.p256dh, p_auth: s.auth }))
    },
    async confirmar(id, usuarioId) { resultado(await db.rpc('confirmar_suscripcion_push', { p_id: id, p_usuario: usuarioId })) },
    async retirar(id) { resultado(await db.rpc('retirar_suscripcion_push', { p_id: id })) },
    async estado(usuarioId, endpoint) { return resultado(await db.rpc('estado_suscripcion_push', { p_usuario: usuarioId, p_endpoint: endpoint })) },
    async quitar(usuarioId, endpoint) { return resultado(await db.rpc('quitar_suscripcion_push', { p_usuario: usuarioId, p_endpoint: endpoint })) },
    async notificacionesActivas() {
      const filas = resultado(await db.from('preferencias').select('notificaciones').eq('id', true).limit(1))
      return filas[0]?.notificaciones === true
    },
    async avisosDelDia(fecha) { return resultado(await db.rpc('avisos_push_del_dia', { p_fecha: fecha })) ?? [] },
    async reclamarEventos() { return resultado(await db.rpc('reclamar_eventos_push')) ?? [] },
    async finalizarEvento(id, token, completo) { resultado(await db.rpc('finalizar_evento_push', { p_id: id, p_token: token, p_completo: completo })) },
    async eventoPendiente(reciboId, fecha) { return resultado(await db.rpc('evento_push_pendiente', { p_recibo: reciboId, p_fecha: fecha })) },
    async vencimientosActivacion(suscripcionId, usuarioId, fecha) {
      return (resultado(await db.rpc('vencimientos_activacion', { p_suscripcion: suscripcionId, p_usuario: usuarioId, p_fecha: fecha })) ?? []).map(f => f.recibo_id)
    },
    async reservarLote(suscripcionId, usuarioId, fecha, recibos) {
      return uno(resultado(await db.rpc('reservar_vencimientos_activacion', { p_suscripcion: suscripcionId, p_usuario: usuarioId, p_fecha: fecha, p_recibos: recibos })))
    },
    async reservarCron(suscripcionId, usuarioId, fecha, recibos) {
      return uno(resultado(await db.rpc('reservar_vencimientos_programados', { p_suscripcion: suscripcionId, p_usuario: usuarioId, p_fecha: fecha, p_recibos: recibos })))
    },
    async reservarRepeticion(suscripcionId, usuarioId, bloque, recibos) {
      return uno(resultado(await db.rpc('reservar_repeticion_push', { p_suscripcion: suscripcionId, p_usuario: usuarioId, p_bloque: bloque, p_recibos: recibos })))
    },
    async finalizarRepeticion(grupo, usuarioId, estado, error) {
      resultado(await db.rpc('finalizar_repeticion_push', { p_grupo: grupo, p_usuario: usuarioId, p_estado: estado, p_error: error ?? null }))
    },
    async finalizarLote(grupo, usuarioId, estado, error) {
      resultado(await db.rpc('finalizar_lote_activacion', { p_grupo: grupo, p_usuario: usuarioId, p_estado: estado, p_error: error ?? null }))
    },
    async reservar({ suscripcionId, usuarioId, fecha, evento, reciboId }) {
      const f = uno(resultado(await db.rpc('reservar_aviso_push', { p_suscripcion: suscripcionId, p_usuario: usuarioId, p_fecha: fecha, p_evento: evento, p_recibo: reciboId })))
      if (!f) throw errorDe({ message: 'reserva_no_disponible' })
      return f
    },
    async finalizar(id, estado, error) { resultado(await db.rpc('finalizar_aviso_push', { p_id: id, p_estado: estado, p_error: error ?? null })) },
  }
}
