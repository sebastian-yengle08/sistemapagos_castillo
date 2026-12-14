// Fases del pago directo (3.4.B). El backend decide; aquí solo se traduce cada fase a lo que la interfaz permite.
// Una reserva autorizada NO es un pago: la obligación sigue pendiente hasta que el backend devuelve fase "confirmada".

export const PASARELA_DIRECTA = 'mercadopago_directo'
export function estadoBotonPago({ recibo, perfil, habilitado, proveedorId, fase, ocupado = false }) {
  const mostrar = Boolean(habilitado && perfil === 'asistente' && proveedorId && recibo?.tipo === 'Proveedor' && recibo.proveedorId === proveedorId && !recibo.prestamoId && recibo.estado !== 'Pagado')
  if (!mostrar) return { mostrar: false, habilitado: false, motivo: '' }
  if (ocupado) return { mostrar: true, habilitado: false, motivo: 'Procesando la operación. Espera su resultado.' }
  if (!fase && recibo.transaccion) return { mostrar: true, habilitado: false, motivo: 'Hay una operación en curso para esta obligación. Consulta su estado antes de pagar.' }
  if (fase === 'autorizada') return { mostrar: true, habilitado: true, motivo: '' }
  return { mostrar: true, habilitado: false, motivo: fase ? descripcionFase(fase).texto : 'Solicita al gerente que autorice una reserva antes de pagar.' }
}

// Fases que mantienen la obligación bloqueada (estado de transacción abierto en la base).
export const FASES_BLOQUEADAS = ['autorizando', 'autorizada', 'capturando', 'cancelando', 'vencida', 'incierta']
// Fases en las que tiene sentido pedir una conciliación explícita (resultado todavía no definitivo).
export const FASES_CONCILIABLES = ['autorizando', 'capturando', 'cancelando', 'vencida', 'incierta']
export const FASES_DEFINITIVAS = ['confirmada', 'cancelada', 'rechazada', 'vencida_confirmada']

/** Fase visible. Igual que la API: una reserva autorizada cuyo límite ya pasó se muestra como vencida. */
export function faseEfectiva(t, ahora = Date.now()) {
  const fase = t?.fase ?? t?.directo_fase ?? null
  const vence = t?.vence_en ?? t?.venceEn
  if (fase === 'autorizada' && vence && Date.parse(vence) <= ahora) return 'vencida'
  return fase
}

/** Normaliza una transacción directa, venga de la API (/api/pago-directo) o de la lectura de Supabase bajo RLS. */
export function normalizarTransaccion(t, ahora = Date.now()) {
  if (!t) return null
  return {
    id: t.id,
    reciboId: t.recibo_id,
    fase: faseEfectiva(t, ahora),
    monto: Number(t.monto),
    moneda: t.moneda ?? 'PEN',
    venceEn: t.vence_en ?? null,
    verificadaEn: t.verificada_en ?? null,
    ultimos4: t.ultimos4 ?? t.tarjeta_ultimos4 ?? null,
    paymentId: t.payment_id ?? null,
  }
}

/** Transacción directa abierta de un recibo ya mapeado (recibo.transaccion), o null. */
export function transaccionDirecta(recibo, ahora = Date.now()) {
  const t = recibo?.transaccion
  if (!t || t.pasarela !== PASARELA_DIRECTA) return null
  return normalizarTransaccion(t, ahora)
}

/** Acciones permitidas por fase y rol. El backend vuelve a comprobarlo todo. */
export function accionesPermitidas(fase, rol, tipo) {
  return {
    capturar: tipo === 'Proveedor' && rol === 'asistente' && fase === 'autorizada',
    cancelar: rol === 'gerente' && ['autorizada','vencida'].includes(fase),
    conciliar: (rol === 'gerente' || rol === 'asistente') && FASES_CONCILIABLES.includes(fase),
    // La reserva solo se ofrece sin operación bloqueada; el backend valida la elegibilidad definitiva.
    reservar: tipo === 'Proveedor' && rol === 'gerente' && !FASES_BLOQUEADAS.includes(fase),
  }
}

export const bloqueaPagoManual = (fase) => FASES_BLOQUEADAS.includes(fase)

/** Texto y tono de cada fase. Tono: neutro | info | pend | venc | pag (mismos tokens que Insignia). */
export const FASES = {
  autorizando: { etiqueta: 'Reservando fondos', texto: 'Mercado Pago está procesando la reserva. No repitas la operación.', tono: 'info', ocupado: true },
  autorizada: { etiqueta: 'Fondos reservados', texto: 'La tarjeta tiene el importe reservado. La obligación sigue pendiente hasta que se capture.', tono: 'info' },
  capturando: { etiqueta: 'Capturando pago', texto: 'Se están cobrando los fondos reservados. Espera la confirmación.', tono: 'info', ocupado: true },
  cancelando: { etiqueta: 'Liberando reserva', texto: 'Se está cancelando la reserva. Espera la confirmación.', tono: 'info', ocupado: true },
  confirmada: { etiqueta: 'Pago confirmado', texto: 'Mercado Pago confirmó la captura y el pago quedó registrado.', tono: 'pag' },
  cancelada: { etiqueta: 'Reserva cancelada', texto: 'La reserva se liberó sin cobro. La obligación vuelve a estar disponible.', tono: 'neutro' },
  rechazada: { etiqueta: 'Reserva rechazada', texto: 'Mercado Pago rechazó la tarjeta. No hubo cobro; puedes intentar con otra tarjeta.', tono: 'venc' },
  vencida: { etiqueta: 'Reserva vencida', texto: 'Venció el plazo para capturar. La obligación sigue bloqueada hasta verificar el resultado con Mercado Pago.', tono: 'venc' },
  vencida_confirmada: { etiqueta: 'Reserva expirada', texto: 'Mercado Pago confirmó que la reserva expiró sin cobro. La obligación vuelve a estar disponible.', tono: 'neutro' },
  incierta: { etiqueta: 'Resultado por verificar', texto: 'No se pudo confirmar el resultado. La obligación queda bloqueada hasta conciliar con Mercado Pago.', tono: 'pend' },
}
export const descripcionFase = (fase) => FASES[fase] ?? { etiqueta: 'Estado desconocido', texto: 'Actualiza para consultar el estado registrado.', tono: 'neutro' }

const MENSAJES = {
  solicitud_invalida: 'La solicitud no es válida. Actualiza la pantalla e inténtalo de nuevo.',
  sin_sesion: 'Tu sesión no es válida. Vuelve a ingresar.',
  sin_acceso: 'Tu cuenta no tiene acceso a esta operación.',
  rol_invalido: 'Tu rol no permite realizar esta operación.',
  no_encontrada: 'No se encontró la operación.',
  metodo_invalido: 'Operación no admitida.',
  collector_no_verificado: 'No se pudo verificar la cuenta receptora de Mercado Pago. No se realizó ninguna operación.',
  configuracion_invalida: 'El servicio de pago directo no está configurado correctamente.',
  limite_excedido: 'El importe supera el límite permitido para pagos directos.',
  origen_no_autorizado: 'Este origen no está autorizado para pagos directos.',
  pagos_directos_deshabilitados: 'Los pagos directos están deshabilitados. No se realizó ninguna operación.',
  operacion_no_disponible: 'La reserva ya no está disponible para esta acción. Actualiza para ver su estado.',
  obligacion_no_disponible: 'La obligación ya no está disponible (pagada, cancelada o con pago registrado).',
  categoria_no_admitida: 'Solo las obligaciones de categoría Proveedor permiten pagos directos.',
  prestamo_no_admitido: 'Las cuotas de préstamos no admiten pago directo.',
  proveedor_no_habilitado: 'El proveedor de esta obligación no está habilitado para pago directo.',
  pago_en_proceso: 'Ya existe una operación en curso para esta obligación.',
  transaccion_inexistente: 'La operación no existe.',
  error_interno: 'Ocurrió un error en el servidor. Consulta el estado antes de reintentar.',
  resultado_incierto: 'No se pudo confirmar el resultado. La operación queda bloqueada; consulta su estado o concilia.',
  sin_respuesta: 'No hubo respuesta del servidor. Consultamos el estado registrado antes de cualquier reintento.',
  en_curso: 'Ya hay una solicitud en curso. Espera su resultado.',
  tarjeta_invalida: 'Los datos devueltos por el formulario de tarjeta no son válidos. No se envió nada.',
}
export const mensajeError = (codigo) => MENSAJES[codigo] ?? MENSAJES.error_interno

/**
 * Construye el objeto `tarjeta` del contrato a partir de lo que entrega el Card Payment Brick.
 * Solo copia los campos permitidos; nunca incluye PAN, CVV ni vencimiento (el Brick no los expone).
 * Devuelve null si falta algo obligatorio o si el Brick no respetó la cuota única.
 */
export function construirTarjeta(datos) {
  if (!datos || typeof datos !== 'object') return null
  const { token, payment_method_id: metodo, issuer_id: emisor, installments, payer } = datos
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(token)) return null
  if (Number(installments) !== 1) return null
  if (typeof metodo !== 'string' || !/^[a-z0-9_]{1,40}$/.test(metodo)) return null
  const email = typeof payer?.email === 'string' ? payer.email.trim() : ''
  if (!/^[^\s@]{1,100}@[^\s@]{1,100}$/.test(email)) return null
  const tarjeta = { token, installments: 1, payment_method_id: metodo, payer: { email } }
  if (emisor !== undefined && emisor !== null && emisor !== '') {
    if (!/^[0-9]{1,20}$/.test(String(emisor))) return null
    tarjeta.issuer_id = String(emisor)
  }
  const doc = payer?.identification
  if (doc?.type && doc?.number) {
    const type = String(doc.type), number = String(doc.number)
    if (!/^[A-Za-z]{1,10}$/.test(type) || !/^[A-Za-z0-9]{1,20}$/.test(number)) return null
    tarjeta.payer.identification = { type, number }
  }
  return tarjeta
}
