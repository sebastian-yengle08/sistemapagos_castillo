// Utilidades HTTP de los endpoints del servidor (misma conducta que api/reporte-mensual.js).
import { createHash, timingSafeEqual } from 'node:crypto'

export function responder(res, estado, cuerpo) {
  res.statusCode = estado
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(cuerpo))
}

/** Comparación en tiempo constante (sobre huellas de igual longitud). */
export function mismoSecreto(recibido, esperado) {
  const a = createHash('sha256').update(String(recibido)).digest()
  const b = createHash('sha256').update(String(esperado)).digest()
  return timingSafeEqual(a, b)
}

export const tokenBearer = (req) => /^Bearer\s+(.+)$/i.exec(String(req.headers?.authorization ?? ''))?.[1]?.trim() ?? null

/** Lee el cuerpo JSON con un límite de tamaño. Lanza si es inválido o demasiado grande. */
export async function leerCuerpo(req, limite = 4096) {
  if (req.body !== undefined) {
    const texto = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {})
    if (texto.length > limite) throw new Error('cuerpo_grande')
    return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body ?? {})
  }
  let texto = ''
  for await (const parte of req) { texto += parte; if (texto.length > limite) throw new Error('cuerpo_grande') }
  return JSON.parse(texto || '{}')
}
