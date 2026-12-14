import { mismoSecreto, responder, tokenBearer } from './_lib/http.js'
import { leerVapid, crearEmisor } from './_lib/emisorPush.js'
import { clienteServicio, crearRepositorioPush, urlSupabase } from './_lib/repositorio.js'
import { procesarEventos } from './_lib/eventosPush.js'

export function crearManejadorEventos({ env = process.env, dependencias } = {}) {
  return async (req, res) => {
    if (req.method !== 'POST') return responder(res, 405, { ok: false })
    if (!env.PUSH_EVENT_SECRET) return responder(res, 503, { ok: false })
    if (!tokenBearer(req) || !mismoSecreto(tokenBearer(req), env.PUSH_EVENT_SECRET)) return responder(res, 401, { ok: false })
    const vapid = leerVapid(env)
    if (!urlSupabase(env) || !env.SUPABASE_SERVICE_ROLE_KEY || !vapid.ok) return responder(res, 503, { ok: false })
    try {
      const repo = dependencias?.repo() ?? crearRepositorioPush(clienteServicio(env))
      const emisor = dependencias?.emisor() ?? crearEmisor(vapid.vapid)
      const cantidad = await procesarEventos({ repo, emisor, log: (etapa, codigo) => console.error(`[eventos-push] ${etapa}: ${codigo}`) })
      return responder(res, 200, { ok: true, cantidad })
    } catch {
      console.error('[eventos-push] procesamiento: error')
      return responder(res, 500, { ok: false })
    }
  }
}
export default crearManejadorEventos()
