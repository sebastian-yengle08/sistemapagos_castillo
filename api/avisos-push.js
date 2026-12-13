// Avisos en el dispositivo (Web Push) cuando una obligación vence hoy (America/Lima).
//  · Programado: GET con Authorization: Bearer CRON_SECRET (Vercel Cron, una vez al día; hora fija 09:00 Lima).
//    Consulta los vencimientos reales, envía por Web Push y registra cada resultado en push_envios (idempotente).
//  · Dispositivo: POST con la sesión de Supabase (Authorization: Bearer <token>), gerente o asistente:
//      { accion: 'estado', endpoint }      → 'confirmada' | 'pendiente' | 'ajena' | 'inexistente'
//      { accion: 'suscribir', suscripcion } → envía vencimiento o confirmación y solo entonces la confirma
//      { accion: 'quitar', endpoint }       → elimina la suscripción del dispositivo (solo si es del usuario)
// Variables del servidor: VAPID_PUBLIC_KEY (o VITE_VAPID_PUBLIC_KEY), VAPID_PRIVATE_KEY, VAPID_SUBJECT, CRON_SECRET,
// SUPABASE_SERVICE_ROLE_KEY, VITE_SUPABASE_URL (o SUPABASE_URL) y VITE_SUPABASE_ANON_KEY. Ver docs/backend/avisos-push.md.
import { leerCuerpo, mismoSecreto, responder, tokenBearer } from './_lib/http.js'
import { CARGA_PRUEBA, cargaAviso, endpointValido, enviarAvisosDelDia, enviarConReintento, fechaLima, ttlHastaFinDelDia, validarSuscripcion } from './_lib/push.js'
import { crearEmisor, leerVapid } from './_lib/emisorPush.js'
import { clienteServicio, crearRepositorioPush, urlSupabase, verificarSesion } from './_lib/repositorio.js'
import { procesarEventos } from './_lib/eventosPush.js'

// Solo códigos cortos: nunca endpoints, claves, tokens ni datos de obligaciones
const registrar = (origen) => (etapa, codigo) => console.error(`[avisos-push] ${origen} ${etapa}: ${codigo}`)

const MENSAJES = {
  sin_sesion: 'Tu sesión no es válida. Vuelve a ingresar.',
  sin_acceso: 'Tu cuenta no tiene acceso a Pagos Castillo.',
  configuracion_incompleta: 'Los avisos al dispositivo no están configurados en el servidor.',
  suscripcion_invalida: 'El navegador entregó una suscripción no válida. Vuelve a intentarlo.',
  servicio_no_admitido: 'Este navegador usa un servicio de avisos no admitido.',
  suscripcion_ajena: 'Este dispositivo tiene los avisos activados con otra cuenta.',
  limite_dispositivos: 'Tu cuenta ya tiene 10 dispositivos con avisos. Desactiva alguno antes de agregar otro.',
  prueba_fallida: 'El servicio de avisos no aceptó el envío a este dispositivo. Vuelve a intentarlo.',
  vapid_rechazada: 'El servicio de avisos rechazó la configuración del servidor. Los avisos no se activaron.',
  solicitud_invalida: 'Solicitud inválida.',
  aviso_pendiente: 'No se pudo confirmar el aviso de vencimiento. Vuelve a intentarlo más tarde.',
}
const error = (res, http, codigo) => responder(res, http, { ok: false, codigo, error: MENSAJES[codigo] ?? 'No se pudo completar la operación.' })

export function crearManejador({ env = process.env, ahora = () => new Date(), dependencias } = {}) {
  const deps = dependencias ?? {
    repo: () => crearRepositorioPush(clienteServicio(env)),
    emisor: (vapid) => crearEmisor(vapid),
    verificar: (t) => verificarSesion(t, env),
  }
  const baseLista = () => !!urlSupabase(env) && !!env.SUPABASE_SERVICE_ROLE_KEY && !!env.VITE_SUPABASE_ANON_KEY

  return async function handler(req, res) {
    try {
      if (req.method === 'GET') {
        if (!env.CRON_SECRET) return responder(res, 503, { ok: false, codigo: 'configuracion_incompleta' })
        const recibido = tokenBearer(req)
        if (!recibido || !mismoSecreto(recibido, env.CRON_SECRET)) return responder(res, 401, { ok: false, codigo: 'no_autorizado' })
        const vapid = leerVapid(env)
        if (!baseLista() || !vapid.ok) { registrar('programado')('configuracion', 'incompleta'); return responder(res, 503, { ok: false, codigo: 'configuracion_incompleta' }) }
        const repo = deps.repo(), emisor = deps.emisor(vapid.vapid), instante = ahora()
        if (repo.reclamarEventos) await procesarEventos({ repo, emisor, ahora: instante, log: registrar('recuperacion') })
        const r = await enviarAvisosDelDia({ repo, emisor, ahora: instante, log: registrar('programado') })
        // 200 aunque haya fallos: quedan registrados en push_envios y Vercel no reintenta por su cuenta
        return responder(res, 200, { ok: true, ...r })
      }

      if (req.method === 'POST') {
        if (!baseLista()) { registrar('dispositivo')('configuracion', 'incompleta'); return error(res, 503, 'configuracion_incompleta') }
        const v = await deps.verificar(tokenBearer(req))
        if (!v.ok) return error(res, v.codigo === 'sin_acceso' ? 403 : 401, v.codigo === 'sin_acceso' ? 'sin_acceso' : 'sin_sesion')
        let cuerpo
        try { cuerpo = await leerCuerpo(req) } catch { return error(res, 400, 'solicitud_invalida') }
        const accion = cuerpo?.accion
        const repo = deps.repo()

        if (accion === 'estado' || accion === 'quitar') {
          if (!endpointValido(cuerpo.endpoint)) return error(res, 400, 'solicitud_invalida')
          if (accion === 'estado') return responder(res, 200, { ok: true, estado: await repo.estado(v.usuarioId, cuerpo.endpoint) })
          const quitada = await repo.quitar(v.usuarioId, cuerpo.endpoint)
          return responder(res, 200, { ok: true, quitada: quitada === true })
        }

        if (accion === 'suscribir') {
          const s = validarSuscripcion(cuerpo.suscripcion)
          if (!s.ok) return error(res, 400, s.codigo)
          const vapid = leerVapid(env)
          if (!vapid.ok) { registrar('dispositivo')('configuracion', 'vapid'); return error(res, 503, 'configuracion_incompleta') }
          let id
          try {
            id = await repo.registrar(v.usuarioId, s)
          } catch (e) {
            const codigo = e?.codigo
            if (codigo === 'suscripcion_ajena') return error(res, 409, codigo)
            if (codigo === 'limite_dispositivos') return error(res, 409, codigo)
            if (codigo === 'sin_acceso') return error(res, 403, codigo)
            if (codigo === 'suscripcion_invalida') return error(res, 400, codigo)
            throw e
          }
          const instante = ahora()
          const fecha = fechaLima(instante)
          const emisor = deps.emisor(vapid.vapid)
          const destino = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }
          const pendientes = await repo.vencimientosActivacion(id, v.usuarioId, fecha)
          if (pendientes.length) {
            const lote = await repo.reservarLote(id, v.usuarioId, fecha, pendientes)
            if (!lote?.reservados?.length) return error(res, 409, 'aviso_pendiente')
            const ids = lote.reservados
            const carga = cargaAviso(ids.length === 1 ? { evento: 'vence_hoy', reciboId: ids[0], fecha } : { evento: 'vence_hoy_resumen', cantidad: ids.length, fecha })
            const envio = await enviarConReintento(emisor, destino, carga, { TTL: ttlHastaFinDelDia(instante), urgency: 'high' })
            try { await repo.finalizarLote(lote.grupo, v.usuarioId, envio.estado, envio.codigo) }
            catch { registrar('dispositivo')('finalizar', 'reserva_incierta'); return error(res, 503, 'aviso_pendiente') }
            if (envio.estado !== 'enviado') return error(res, 502, envio.estado === 'incierto' ? 'aviso_pendiente' : envio.codigo === 'vapid_rechazada' ? 'vapid_rechazada' : 'prueba_fallida')
            return responder(res, 200, { ok: true, estado: 'confirmada' })
          }
          const envio = await enviarConReintento(emisor, destino,
            CARGA_PRUEBA, { TTL: 600, urgency: 'high' })
          if (envio.estado !== 'enviado') {
            registrar('dispositivo')('prueba', envio.codigo)
            await repo.retirar(id).catch(() => {})
            return error(res, 502, envio.codigo === 'vapid_rechazada' ? 'vapid_rechazada' : 'prueba_fallida')
          }
          await repo.confirmar(id, v.usuarioId)
          return responder(res, 200, { ok: true, estado: 'confirmada' })
        }

        return error(res, 400, 'solicitud_invalida')
      }

      res.setHeader('Allow', 'GET, POST')
      return responder(res, 405, { ok: false, codigo: 'metodo_no_permitido' })
    } catch (e) {
      registrar(req.method === 'GET' ? 'programado' : 'dispositivo')('inesperado', e?.codigo ?? e?.code ?? 'error')
      return responder(res, 500, { ok: false, codigo: 'error_interno', error: 'No se pudo completar la operación.' })
    }
  }
}

export default crearManejador()
