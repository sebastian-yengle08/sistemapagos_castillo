// Operaciones explícitas: el cliente autenticado y RLS son la autoridad.
const campos = { tipo: 'tipo', empresa: 'empresa', codigo: 'codigo', fechaLimite: 'fecha_limite', monto: 'monto', igv: 'igv', concepto: 'concepto', proveedorId: 'proveedor_id', titular: 'titular' }
export function datosRecibo(datos) {
  return Object.fromEntries(Object.entries(campos).filter(([k]) => datos[k] !== undefined).map(([k, v]) => [v, datos[k]]))
}
export function mapearRecibo(f, pagos, transacciones) {
  const p = pagos.find(x => x.recibo_id === f.id && !x.anulado_en)
  const t = transacciones.find(x => x.recibo_id === f.id && ['creada', 'procesando', 'incierta'].includes(x.estado))
  return { id: f.id, tipo: f.tipo, empresa: f.empresa, codigo: f.codigo, fechaLimite: f.fecha_limite, monto: Number(f.monto), igv: f.igv, estado: f.estado, concepto: f.concepto, proveedorId: f.proveedor_id, titular: f.titular, prestamoId: f.prestamo_id, cuota: f.cuota, creadoEn: f.creado_en, version: f.version,
    pago: p ? { id: p.id, fecha: p.fecha, monto: Number(p.monto), interes: Number(p.interes), medio: p.medio, fotoPath: p.comprobante_path, fotoHash: p.comprobante_hash, verificacionOcr: p.verificacion_ocr ?? null, origen: p.origen } : null,
    transaccion: t ? { ...t, estado: 'Procesando' } : null }
}
const resultado = ({ data, error }) => { if (error) throw error; return data }
export function crearOperaciones(cliente) {
  if (!cliente) throw new Error('No hay conexión configurada')
  async function leerTabla(tabla) {
    const filas = []
    for (let desde = 0; ; desde += 1000) {
      const columnas = tabla === 'proveedores' ? 'id,nombre,destino,activo,creado_por,creado_en,version,documento,correo,telefono' : '*'
      const lote = resultado(await cliente.from(tabla).select(columnas).order('id').range(desde, desde + 999))
      filas.push(...lote)
      if (lote.length < 1000) return filas
    }
  }
  async function leer() {
    const [recibos, pagos, transacciones, proveedores, prestamos, preferencias, medios] = await Promise.all(['recibos', 'pagos', 'transacciones_pago', 'proveedores', 'prestamos', 'preferencias', 'medios_pago'].map(leerTabla))
    return { recibos: recibos.filter(r => !r.cancelado_en).map(r => mapearRecibo(r, pagos, transacciones)), proveedores, preferencias: preferencias[0] ?? null, medios, prestamos: prestamos.filter(p => !p.cancelado_en).map(p => ({ id: p.id, entidad: p.entidad, titular: p.titular, numCuotas: p.num_cuotas, montoCuota: Number(p.monto_cuota), montoTotal: Number(p.monto_total), primeraFecha: p.primera_fecha, correlativo: p.correlativo })) }
  }
  async function crear(datos) { return resultado(await cliente.from('recibos').insert(datosRecibo(datos)).select().single()) }
  async function editar(id, version, datos) {
    const filas = resultado(await cliente.from('recibos').update(datosRecibo(datos)).eq('id', id).eq('version', version).select())
    if (filas.length !== 1) throw new Error('La obligación cambió o ya no se puede editar. Actualiza e inténtalo de nuevo.')
    return filas[0]
  }
  async function eliminar(id, version) {
    const filas = resultado(await cliente.from('recibos').delete().eq('id', id).eq('version', version).select('id'))
    if (filas.length !== 1) throw new Error('La obligación cambió o ya no se puede eliminar. Actualiza e inténtalo de nuevo.')
  }
  async function guardarProveedor(d) {
    const fila = Object.fromEntries(['nombre', 'destino', 'documento', 'correo', 'telefono', 'activo'].filter(k => d[k] !== undefined).map(k => [k, typeof d[k] === 'string' ? d[k].trim() || null : d[k]]))
    if (d.id) return resultado(await cliente.from('proveedores').update(fila).eq('id', d.id).select('id').single())
    return resultado(await cliente.from('proveedores').insert(fila).select('id').single())
  }
  async function guardarPreferencias(d) {
    const permitidos = ['correo_reportes', 'notificaciones', 'hora_aviso']
    const fila = Object.fromEntries(permitidos.filter(k => d[k] !== undefined).map(k => [k, d[k]]))
    return resultado(await cliente.from('preferencias').update(fila).eq('id', true).select().single())
  }
  async function guardarMedio(d) {
    const permitidos = ['alias', 'tipo', 'marca', 'ultimos4', 'referencia', 'estado', 'predeterminado']
    const fila = Object.fromEntries(permitidos.filter(k => d[k] !== undefined).map(k => [k, d[k]]))
    return d.id ? resultado(await cliente.from('medios_pago').update(fila).eq('id', d.id).select().single()) : resultado(await cliente.from('medios_pago').insert(fila).select().single())
  }
  async function seleccionarMedio(id) { return resultado(await cliente.rpc('seleccionar_medio_predeterminado', { p_id: id })) }
  async function listarCuentas() { return resultado(await cliente.rpc('listar_cuentas')) }
  async function crearPrestamo(d) { return resultado(await cliente.rpc('crear_prestamo', { p_entidad: d.entidad, p_titular: d.titular, p_num_cuotas: d.numCuotas, p_monto_cuota: d.montoCuota, p_primera_fecha: d.primeraFecha })) }
  async function editarPrestamo(id, d) { return resultado(await cliente.rpc('editar_prestamo', { p_id: id, p_entidad: d.entidad, p_titular: d.titular, p_monto_cuota: d.montoCuota, p_fecha_pendiente: d.primeraFecha })) }
  async function cancelarPrestamo(id, motivo) { return resultado(await cliente.rpc('cancelar_prestamo', { p_id: id, p_motivo: motivo })) }
  async function registrar(id, d) { return resultado(await cliente.rpc('registrar_pago', { p_recibo_id: id, p_interes: d.interes || 0, p_fecha: d.fecha, p_medio: d.medio, p_comprobante_path: d.fotoPath, p_comprobante_hash: d.fotoHash, p_verificacion_ocr: d.verificacionOcr ?? null, p_numero_operacion: d.numeroOperacion || null })) }
  async function corregir(id, d) { return resultado(await cliente.rpc('corregir_pago', { p_pago_id: id, p_fecha: d.fecha, p_medio: d.medio, p_comprobante_path: d.fotoPath, p_comprobante_hash: d.fotoHash, p_motivo: d.motivo || null })) }
  async function subir(blob) {
    const ext = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[blob.type]
    if (!ext || blob.size > 10 * 1024 * 1024 || !blob.size) throw new Error('Selecciona un PDF o imagen válida de hasta 10 MB.')
    const path = `${crypto.randomUUID()}.${ext}`
    resultado(await cliente.storage.from('vouchers').upload(path, blob, { contentType: blob.type }))
    return path
  }
  async function urlFirmada(path) { return resultado(await cliente.storage.from('vouchers').createSignedUrl(path, 120)).signedUrl }
  // Registro de envíos del reporte mensual (RLS: solo el gerente lo lee; nadie del cliente escribe).
  async function enviosReporte(mes) {
    return resultado(await cliente.from('reportes_enviados').select('id,mes,origen,estado,intento,destinatario,error_codigo,creado_en,enviado_en,actualizado_en').eq('mes', mes).order('creado_en', { ascending: false }).limit(10))
  }
  // El envío lo hace el servidor: valida la sesión y el rol en la base; el navegador nunca ve credenciales de correo.
  async function enviarReporte(mes, solicitud, buscar = fetch) {
    const { data } = await cliente.auth.getSession()
    const token = data?.session?.access_token
    if (!token) return { ok: false, codigo: 'sin_sesion', error: 'Tu sesión no es válida. Vuelve a ingresar.' }
    let respuesta
    try {
      respuesta = await buscar('/api/reporte-mensual', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ mes, solicitud }) })
    } catch {
      return { ok: false, estado: 'incierto', codigo: 'sin_respuesta', error: 'No hubo respuesta del servidor. Revisa el registro de envíos antes de reintentar.' }
    }
    const cuerpo = await respuesta.json().catch(() => ({}))
    return { ...cuerpo, ok: respuesta.ok && cuerpo.ok === true, http: respuesta.status }
  }
  return { leer, crear, editar, eliminar, guardarProveedor, guardarPreferencias, guardarMedio, seleccionarMedio, listarCuentas, crearPrestamo, editarPrestamo, cancelarPrestamo, registrar, corregir, subir, urlFirmada, enviosReporte, enviarReporte }
}
