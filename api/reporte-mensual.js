// Reporte mensual de pagos en PDF, enviado por correo (Gmail) al destinatario configurado por el gerente.
//  · Automático: Vercel Cron llama con GET (cabecera Authorization: Bearer CRON_SECRET) los días 1 a 3 de cada mes
//    (UTC 10:00 = 05:00 en Lima). Envía el reporte del mes ANTERIOR según America/Lima; los días 2 y 3 solo
//    reintentan un envío fallido. Un envío aceptado, en curso o incierto nunca se repite automáticamente.
//  · Manual: el gerente lo pide con POST desde Reportes (Authorization: Bearer <token de sesión de Supabase>).
// Variables del servidor: GMAIL_USER, GMAIL_APP_PASSWORD, CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY,
// VITE_SUPABASE_URL (o SUPABASE_URL) y VITE_SUPABASE_ANON_KEY. REPORT_TO NO se usa: el destinatario es
// preferencias.correo_reportes (ver docs/backend/reportes.md).
import { timingSafeEqual, createHash } from 'node:crypto'
import { enviarReporte, mensajeDe, mesValido, periodoAutomatico } from './_lib/reporte.js'
import { clienteServicio, crearRepositorio, verificarGerente } from './_lib/repositorio.js'
import { crearTransporte, faltantesSmtp } from './_lib/transporte.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const BASE = ['VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']

function responder(res, estado, cuerpo) {
  res.statusCode = estado
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(cuerpo))
}

/** Comparación en tiempo constante (sobre huellas de igual longitud). */
function mismoSecreto(recibido, esperado) {
  const a = createHash('sha256').update(String(recibido)).digest()
  const b = createHash('sha256').update(String(esperado)).digest()
  return timingSafeEqual(a, b)
}

const token = (req) => /^Bearer\s+(.+)$/i.exec(String(req.headers?.authorization ?? ''))?.[1]?.trim() ?? null

async function leerCuerpo(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {})
  let texto = ''
  for await (const parte of req) { texto += parte; if (texto.length > 4096) throw new Error('cuerpo_grande') }
  return JSON.parse(texto || '{}')
}

// Solo códigos cortos: nunca secretos, correos, importes ni respuestas SMTP
const registrar = (origen) => (etapa, codigo) => console.error(`[reporte-mensual] ${origen} ${etapa}: ${codigo}`)

const ESTADO_HTTP = { enviado: 200, sin_destinatario: 409, fallido: 502, incierto: 502 }
const HTTP_RECHAZO = { solo_gerente: 403, limite_envios: 429, envio_en_curso: 409, solicitud_repetida: 409, mes_invalido: 400, mes_futuro: 400 }

export function crearManejador({ env = process.env, ahora = () => new Date(), dependencias } = {}) {
  const deps = dependencias ?? {
    repo: () => crearRepositorio(clienteServicio(env)),
    transporte: () => crearTransporte(env),
    verificar: (t) => verificarGerente(t, env),
  }
  return async function handler(req, res) {
    try {
      const faltan = [...BASE.filter((k) => !env[k]), ...faltantesSmtp(env)]
      if (!env.SUPABASE_URL && !env.VITE_SUPABASE_URL) faltan.push('VITE_SUPABASE_URL')

      if (req.method === 'GET') {
        // Ejecución programada. Sin CRON_SECRET configurado no se acepta ninguna llamada.
        if (!env.CRON_SECRET) return responder(res, 503, { ok: false, codigo: 'configuracion_incompleta' })
        const recibido = token(req)
        if (!recibido || !mismoSecreto(recibido, env.CRON_SECRET)) return responder(res, 401, { ok: false, codigo: 'no_autorizado' })
        if (faltan.length) { registrar('automatico')('configuracion', 'incompleta'); return responder(res, 503, { ok: false, codigo: 'configuracion_incompleta' }) }
        const periodo = periodoAutomatico(ahora())
        if (!periodo.enVentana) return responder(res, 200, { ok: true, estado: 'omitido', codigo: 'fuera_de_ventana' })
        const r = await enviarReporte({ repo: deps.repo(), transporte: deps.transporte(), remitente: env.GMAIL_USER || 'reportes@pagos-castillo.local', mes: periodo.mes, origen: 'automatico', ahora: ahora(), log: registrar('automatico') })
        // El cron recibe 200 aunque el envío falle: el resultado queda registrado y Vercel no reintenta por su cuenta
        return responder(res, 200, { ok: r.estado === 'enviado' || r.estado === 'omitido', estado: r.estado, codigo: r.codigo ?? null, mes: r.mes })
      }

      if (req.method === 'POST') {
        // Sin URL o clave pública de Supabase no se puede validar la sesión: es un problema de configuración (503)
        if ((!env.SUPABASE_URL && !env.VITE_SUPABASE_URL) || !env.VITE_SUPABASE_ANON_KEY) {
          registrar('manual')('configuracion', 'incompleta')
          return responder(res, 503, { ok: false, codigo: 'configuracion_incompleta', error: 'El envío de correos no está configurado en el servidor.' })
        }
        const verificacion = await deps.verificar(token(req))
        if (!verificacion.ok) {
          const http = verificacion.codigo === 'solo_gerente' ? 403 : 401
          return responder(res, http, { ok: false, codigo: verificacion.codigo, error: verificacion.codigo === 'solo_gerente' ? mensajeDe('solo_gerente') : 'Tu sesión no es válida. Vuelve a ingresar.' })
        }
        let cuerpo
        try { cuerpo = await leerCuerpo(req) } catch { return responder(res, 400, { ok: false, codigo: 'solicitud_invalida', error: 'Solicitud inválida.' }) }
        const { mes, solicitud } = cuerpo ?? {}
        if (!mesValido(mes)) return responder(res, 400, { ok: false, codigo: 'mes_invalido', error: mensajeDe('mes_invalido') })
        if (typeof solicitud !== 'string' || !UUID.test(solicitud)) return responder(res, 400, { ok: false, codigo: 'solicitud_invalida', error: 'Solicitud inválida.' })
        if (faltan.length) { registrar('manual')('configuracion', 'incompleta'); return responder(res, 503, { ok: false, codigo: 'configuracion_incompleta', error: 'El envío de correos no está configurado en el servidor.' }) }

        const r = await enviarReporte({ repo: deps.repo(), transporte: deps.transporte(), remitente: env.GMAIL_USER || 'reportes@pagos-castillo.local', mes, origen: 'manual', solicitud, solicitadoPor: verificacion.usuarioId, ahora: ahora(), log: registrar('manual') })
        if (r.estado === 'rechazado' || r.estado === 'omitido') {
          return responder(res, HTTP_RECHAZO[r.codigo] ?? 503, { ok: false, estado: r.estado, codigo: r.codigo, error: mensajeDe(r.codigo) })
        }
        return responder(res, ESTADO_HTTP[r.estado] ?? 500, { ok: r.estado === 'enviado', estado: r.estado, codigo: r.codigo ?? null, mes: r.mes, destinatario: r.destinatario ?? null, pagos: r.pagos ?? null })
      }

      res.setHeader('Allow', 'GET, POST')
      return responder(res, 405, { ok: false, codigo: 'metodo_no_permitido' })
    } catch (e) {
      registrar(req.method === 'GET' ? 'automatico' : 'manual')('inesperado', e?.codigo ?? e?.code ?? 'error')
      return responder(res, 500, { ok: false, codigo: 'error_interno', error: 'No se pudo procesar el envío.' })
    }
  }
}

export default crearManejador()
