// Aviso repetido cada 10 minutos (18:00-23:00 Lima) de las obligaciones que vencen hoy y siguen sin pagarse.
// Lo llama pg_cron desde la base (migración 00022) con POST y el mismo secreto exclusivo del procesador de eventos
// (PUSH_EVENT_SECRET, distinto de CRON_SECRET). Fuera de la ventana responde "omitido" sin tocar nada.
import { mismoSecreto, responder, tokenBearer } from './_lib/http.js'
import { leerVapid, crearEmisor } from './_lib/emisorPush.js'
import { clienteServicio, crearRepositorioPush, urlSupabase } from './_lib/repositorio.js'
import { repetirAvisos } from './_lib/push.js'

export function crearManejadorRepeticion({ env = process.env, ahora = () => new Date(), dependencias } = {}) {
  return async (req, res) => {
    if (req.method !== 'POST') return responder(res, 405, { ok: false })
    if (!env.PUSH_EVENT_SECRET) return responder(res, 503, { ok: false })
    if (!tokenBearer(req) || !mismoSecreto(tokenBearer(req), env.PUSH_EVENT_SECRET)) return responder(res, 401, { ok: false })
    const vapid = leerVapid(env)
    if (!urlSupabase(env) || !env.SUPABASE_SERVICE_ROLE_KEY || !vapid.ok) return responder(res, 503, { ok: false })
    try {
      const repo = dependencias?.repo() ?? crearRepositorioPush(clienteServicio(env))
      const emisor = dependencias?.emisor() ?? crearEmisor(vapid.vapid)
      // Solo códigos cortos: nunca endpoints, claves, tokens ni datos de obligaciones
      const r = await repetirAvisos({ repo, emisor, ahora: ahora(), log: (etapa, codigo) => console.error(`[avisos-repeticion] ${etapa}: ${codigo}`) })
      return responder(res, 200, { ok: true, ...r })
    } catch {
      console.error('[avisos-repeticion] procesamiento: error')
      return responder(res, 500, { ok: false })
    }
  }
}
export default crearManejadorRepeticion()
