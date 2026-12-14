import { normalizarTransaccion } from './fases.js'
export function reservaSinCobro(fase) { return ['cancelada', 'rechazada', 'vencida_confirmada'].includes(fase) }

export function buscarObligaciones(recibos, consulta, nombreProveedor) {
  const termino = consulta.trim().toLocaleLowerCase('es-PE')
  return recibos.filter((r) => [nombreProveedor(r.proveedorId, r.empresa), r.codigo, r.concepto].some((v) => String(v ?? '').toLocaleLowerCase('es-PE').includes(termino)))
}

/**
 * Ejecuta una acción de pago directo y, si el resultado es incierto (red, 5xx, resultado_incierto),
 * consulta el estado persistido en lugar de repetir la operación.
 * Devuelve { tipo: 'resultado' | 'incierto' | 'error', transaccion?, codigo? }.
 */
export async function ejecutarOperacion(servicio, { accion, transaccionId, reciboId, tarjeta }) {
  const r = accion === 'reservar' ? await servicio.reservar(reciboId, tarjeta) : await servicio[accion](transaccionId)
  if (r.ok) return { tipo: 'resultado', transaccion: normalizarTransaccion(r.datos) }
  if (!r.incierto) return { tipo: 'error', codigo: r.codigo }
  const recuperado = accion === 'reservar' ? await servicio.recuperarRecibo(reciboId) : await servicio.recuperarTransaccion(transaccionId)
  return { tipo: 'incierto', codigo: r.codigo, transaccion: recuperado.ok ? normalizarTransaccion(recuperado.datos) : null }
}

/** La configuración pública solo habilita la presentación; el servidor decide las operaciones. */
export function leerConfigDirecto(env = {}, hostname = '', protocol = '') {
  const modo=env.VITE_DIRECT_PAYMENTS_MODE || 'sandbox'
  const produccion=modo==='produccion'
  const valor=produccion ? env.VITE_MP_RIOS_PRODUCTION_PUBLIC_KEY : env.VITE_MP_RIOS_SANDBOX_PUBLIC_KEY
  const publicKey = typeof valor === 'string' ? valor.trim() : ''
  const proveedorId = typeof env.VITE_MP_RIOS_PROVEEDOR_ID === 'string' ? env.VITE_MP_RIOS_PROVEEDOR_ID.trim() : ''
  const llaveOk = (produccion ? /^APP_USR-[A-Za-z0-9_-]+$/ : /^TEST-[A-Za-z0-9_-]+$/).test(publicKey)
  const proveedorOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(proveedorId)
  const local = env.DEV === true && ['localhost', '127.0.0.1'].includes(hostname)
  const origenOk=produccion ? protocol==='https:' && hostname==='sistemapagos-castillo.vercel.app' : modo==='sandbox' && local
  return { ok: origenOk && llaveOk && proveedorOk, modo, publicKey: llaveOk ? publicKey : null, proveedorId: proveedorOk ? proveedorId : null }
}

/** Obligaciones que el gerente puede intentar reservar. El backend vuelve a validar todo. */
export function obligacionesElegibles(recibos, proveedorId) {
  if (!proveedorId) return []
  return recibos.filter((r) => r.tipo === 'Proveedor' && r.estado !== 'Pagado' && !r.prestamoId && !r.pago && !r.transaccion && r.proveedorId === proveedorId && Number(r.monto) > 0)
    .sort((a, b) => (a.fechaLimite < b.fechaLimite ? -1 : a.fechaLimite > b.fechaLimite ? 1 : 0))
}
