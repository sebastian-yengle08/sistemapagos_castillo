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
 */
export async function verificarGerente(token, env = process.env) {
  if (!token) return { ok: false, codigo: 'sin_sesion' }
  const db = createClient(urlSupabase(env), env.VITE_SUPABASE_ANON_KEY, { ...opciones, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: usuario, error } = await db.auth.getUser(token)
  if (error || !usuario?.user?.id) return { ok: false, codigo: 'sin_sesion' }
  const { data: rol, error: errorRol } = await db.rpc('rol_actual')
  if (errorRol) return { ok: false, codigo: 'sin_sesion' }
  if (rol !== 'gerente') return { ok: false, codigo: 'solo_gerente' }
  return { ok: true, usuarioId: usuario.user.id }
}
