export function deudasVisibles(recibos, hoy, futuras = false) {
  return recibos.filter((r) => r.estado !== 'Pagado' && (futuras || r.fechaLimite.slice(0, 7) <= hoy.slice(0, 7)))
    .sort((a, b) => a.fechaLimite.localeCompare(b.fechaLimite))
}

export function resolverPago(deuda, resultado, fecha) {
  if (deuda?.estado === 'Pagado' || deuda?.transaccion?.estado !== 'Procesando') return null
  if (resultado === 'rechazado') return { ...deuda, transaccion: { ...deuda.transaccion, estado: 'Rechazado' } }
  if (resultado !== 'aprobado') return null
  return { ...deuda, estado: 'Pagado', transaccion: { ...deuda.transaccion, estado: 'Aprobado' }, pago: { monto: deuda.monto, fecha, medio: deuda.transaccion.medio, referencia: deuda.transaccion.referencia, simulado: true } }
}
