// HU-03: ventana para registrar el pago, con los datos ya llenados y la FOTO DEL VOUCHER.
// Con modo="corregir" sirve para corregir un pago ya registrado (recibo Pagado).
// Tiene dos pasos en la MISMA ventana: el formulario y la verificación del comprobante contra los datos.
// Nada se sube ni se registra hasta pulsar Confirmar en la verificación.
import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, Camera, CheckCircle2, ImagePlus, Loader2, ScanText } from 'lucide-react'
import { Boton, Campo, Chip, Ventana, claseInput } from './ui'
import VistaComprobante, { useComprobanteGuardado } from './VistaComprobante'
import { MEDIOS } from '../config/constantes'
import { operaciones, refrescarDatos } from '../data/datosReales'
import { useDatos } from '../data/useDatos'
import { comprimirImagen, hashBlob } from '../utils/imagen'
import { formatoFecha, hoyISO } from '../utils/fechas'
import { formatoSoles, leerMonto } from '../utils/dinero'
import { soloMontoCuota } from '../utils/validacion'
import { interesDePago } from '../utils/prestamos'
import { textoCuota, validarPago } from '../utils/pago'
import { compararVoucher, extraerOperacion } from '../utils/voucher'
import { leerTextoVoucher } from '../utils/leerVoucher'

const NOMBRE_POR_TIPO = { Servicio: 'Servicio', Proveedor: 'Proveedor', Impuesto: 'Impuesto' }

const ICONO_LECTURA = { coincide: '✓', no_coincide: '⚠', no_encontrado: '—' }
const TEXTO_LECTURA = { coincide: 'Coincide', no_coincide: 'No coincide', no_encontrado: 'No encontrado' }

/** Resultado de la lectura automática del voucher (OCR), fila por fila. */
function LecturaVoucher({ lectura, comparacion, esperado }) {
  if (!lectura) return null
  const filas = comparacion && [
    ['Monto', comparacion.monto, formatoSoles(esperado.monto)],
    ['Fecha de pago', comparacion.fecha, formatoFecha(esperado.fecha)],
    ...(comparacion.referencia ? [['Código o RUC', comparacion.referencia, esperado.referencias.filter(Boolean).join(' · ')]] : []),
  ]
  return (
    <section aria-label="Lectura automática del voucher" className="voucher-ocr mt-3 rounded-2xl border border-borde bg-sup px-4 py-3">
      <h3 className="flex items-center gap-2 text-sm font-bold text-tinta"><ScanText size={16} aria-hidden="true" /> Lectura automática del voucher</h3>
      {lectura.estado === 'leyendo' && <p role="status" className="mt-2 flex items-center gap-2 text-sm text-suave"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Leyendo voucher…</p>}
      {lectura.estado === 'error' && <p className="mt-2 text-sm text-suave">No se pudo leer el voucher automáticamente. Revísalo a simple vista.</p>}
      {lectura.estado === 'listo' && comparacion.resultado === 'sin_lectura' && <p className="mt-2 text-sm text-suave">No se encontró texto legible en el voucher. Revísalo a simple vista.</p>}
      {lectura.estado === 'listo' && comparacion.resultado !== 'sin_lectura' && (
        <ul className="mt-2 grid gap-1.5 text-sm">
          {filas.map(([etiqueta, estado, valor]) => (
            <li key={etiqueta} className={`voucher-ocr-row is-${estado}`}>
              <span aria-hidden="true" className="voucher-ocr-icon">{ICONO_LECTURA[estado]}</span>
              <span className="text-suave">{etiqueta} <b className="text-tinta">{valor}</b></span>
              <span className="voucher-ocr-state">{TEXTO_LECTURA[estado]}</span>
            </li>
          ))}
          </ul>
      )}
    </section>
  )
}

function Dato({ etiqueta, children, destacado = false }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 border-b border-borde py-2.5 ${destacado ? 'border-b-0 pt-3' : ''}`}>
      <dt className={destacado ? 'font-semibold text-tinta' : 'text-sm text-suave'}>{etiqueta}</dt>
      <dd className={`min-w-0 break-words text-right font-semibold text-tinta ${destacado ? 'text-xl text-brand' : ''}`}>{children}</dd>
    </div>
  )
}

export default function RegistrarPagoModal({ recibo, modo = 'registrar', onCerrar }) {
  const corrigiendo = modo === 'corregir'
  const previo = corrigiendo ? recibo.pago : null
  // El último medio usado con esta empresa viene ya seleccionado (si existe)
  const ultimo = null
  const esCuota = !!recibo.prestamoId
  // Mora/interés ya guardado: al corregir solo se muestra, no se modifica.
  const interesGuardado = previo ? interesDePago(previo, recibo.monto) : 0
  const [agregarInteres, setAgregarInteres] = useState(false)
  const [interes, setInteres] = useState('')
  const [fecha, setFecha] = useState(() => {
    // Si el pago anterior tuviera una fecha fuera del rango permitido, se muestra hoy
    // para que el calendario no quede atascado en un año anterior.
    const anterior = previo?.fecha
    return anterior && anterior <= hoyISO() ? anterior : hoyISO()
  })
  const [medio, setMedio] = useState(previo?.medio ?? ultimo)
  // N.° de operación del voucher: se prellena con la lectura automática; el asistente puede corregirlo.
  const [operacion, setOperacion] = useState('')
  const operacionEditada = useRef(false)
  const operacionNormalizada = operacion.toUpperCase().replace(/[\s-]/g, '')
  const pideOperacion = !corrigiendo && medio !== 'Efectivo'
  
  const [errores, setErrores] = useState({})
  const [listo, setListo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [incierto, setIncierto] = useState(false)
  const hoy = hoyISO() // fecha de hoy en Lima: la fecha de pago no puede ser futura
  const limite = new Date(`${recibo.fechaLimite}T12:00:00Z`)
  limite.setUTCFullYear(limite.getUTCFullYear() - 1)
  const rango = { min: limite.toISOString().slice(0, 10), max: hoy }
  const fechaMinima = rango.min

  // Monto pagado = monto de la cuota/recibo + mora/interés. Siempre es calculado.
  const montoBase = Number(recibo.monto) || 0
  const interesTexto = agregarInteres ? interes.trim() : ''
  const interesNum = interesTexto === '' ? 0 : leerMonto(interesTexto)
  const interesValido = Number.isFinite(interesNum) && interesNum >= 0
  const totalPagado = corrigiendo
    ? Number(previo?.monto) || montoBase
    : Math.round((montoBase + (interesValido ? interesNum : 0)) * 100) / 100

  // Foto del voucher: la ya guardada (al corregir) o una nueva elegida ahora (se sube al confirmar)
  const [fotoGuardada] = useState(previo?.fotoPath ? { path: previo.fotoPath } : null)
  const [fotoNueva, setFotoNueva] = useState(null) // { blob, hash, vista }
  // Lectura automática del voucher nuevo: empieza al elegir el archivo para estar lista al revisar.
  const [lectura, setLectura] = useState(null) // { hash, estado: 'leyendo' | 'listo' | 'error', texto }
  const [revisadoManual, setRevisadoManual] = useState(false)
  const [fotoRechazada, setFotoRechazada] = useState(false) // se intentó subir una foto repetida
  const [procesando, setProcesando] = useState(false)
  const camara = useRef(null)
  const galeria = useRef(null)
  const enviando = useRef(false)
  useEffect(() => () => fotoNueva && URL.revokeObjectURL(fotoNueva.vista), [fotoNueva])

  async function elegirFoto(e) {
    const archivo = e.target.files?.[0]
    e.target.value = '' // permite elegir la misma foto otra vez
    if (!archivo) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(archivo.type)) return setErrores((x) => ({ ...x, foto: 'Elige un PDF, JPEG, PNG o WebP.' }))
    if (archivo.size > 10 * 1024 * 1024 || !archivo.size) return setErrores((x) => ({ ...x, foto: 'El archivo debe pesar hasta 10 MB.' }))
    setProcesando(true)
    try {
      const blob = archivo.type === 'application/pdf' ? archivo : await comprimirImagen(archivo)
      const hash = await hashBlob(blob)
      setFotoNueva({ blob, hash, vista: URL.createObjectURL(blob) })
      setRevisadoManual(false)
      setLectura({ hash, estado: 'leyendo', texto: '' })
      leerTextoVoucher(archivo)
        .then((texto) => {
          setLectura((l) => (l?.hash === hash ? { hash, estado: 'listo', texto } : l))
          const leida = extraerOperacion(texto)
          if (leida && !operacionEditada.current) setOperacion(leida)
        })
        .catch(() => setLectura((l) => (l?.hash === hash ? { hash, estado: 'error', texto: '' } : l)))
      setFotoRechazada(false)
      setErrores((x) => ({ ...x, foto: undefined }))
    } catch (err) {
      setErrores((x) => ({ ...x, foto: err.usuario ? err.message : 'No se pudo leer esa foto. Prueba con otra.' }))
    }
    setProcesando(false)
  }
  const vista = fotoNueva?.vista ?? null
  const [imagenFallida, setImagenFallida] = useState(false)

  function mantenerFotoActual() {
    setFotoNueva(null)
    setLectura(null)
    setFotoRechazada(false)
    setErrores((x) => ({ ...x, foto: undefined }))
  }

  // Paso actual: 'formulario' o 'verificacion'. Al cambiar de paso, el foco va al título del paso.
  const [paso, setPaso] = useState('formulario')
  const tituloPaso = useRef(null)
  const primerPaso = useRef(true)
  useEffect(() => {
    if (primerPaso.current) { primerPaso.current = false; return }
    tituloPaso.current?.focus()
  }, [paso])

  const { prestamos = [], proveedores = [] } = useDatos() ?? {}
  // Al corregir sin foto nueva, la verificación muestra la foto ya guardada.
  const guardado = useComprobanteGuardado(paso === 'verificacion' && !fotoNueva && fotoGuardada ? fotoGuardada.path : undefined)

  const validar = () => {
    const e = validarPago({ totalPagado, montoBase, corrigiendo, esCuota, agregarInteres, interesTexto, interesNum, fecha, hoy, medio, tieneFoto: !!(fotoNueva || fotoGuardada) })
    if (pideOperacion && !operacionNormalizada) e.operacion = 'Escribe el número de operación que aparece en el voucher.'
    else if (pideOperacion && !/^[A-Z0-9]{4,30}$/.test(operacionNormalizada)) e.operacion = 'El número de operación debe tener de 4 a 30 letras o números.'
    return e
  }

  // "Revisar pago": solo pasa a la verificación si los datos son válidos. No sube ni registra nada.
  function revisar() {
    if (enviando.current || incierto || fotoRechazada || procesando) return
    const e = validar()
    setErrores(e)
    if (Object.keys(e).length) return
    setImagenFallida(false)
    setPaso('verificacion')
  }

  function volverAlFormulario() {
    if (enviando.current) return
    setPaso('formulario')
  }

  function cambiarComprobante() {
    if (enviando.current) return
    setPaso('formulario')
    galeria.current?.click()
  }

  // Comparación del texto leído con el pago (solo para un voucher nuevo y ya leído).
  const lecturaActual = fotoNueva && lectura?.hash === fotoNueva.hash ? lectura : null
  const proveedorRecibo = recibo.tipo === 'Proveedor' ? proveedores.find((p) => p.id === recibo.proveedorId) : null
  const esperado = { monto: totalPagado, fecha, referencias: [recibo.codigo, proveedorRecibo?.documento].filter(Boolean) }
  const comparacion = lecturaActual?.estado === 'listo' ? compararVoucher(lecturaActual.texto, esperado) : null
  const verificacionOcr = !lecturaActual || lecturaActual.estado === 'leyendo' ? null : lecturaActual.estado === 'error' ? 'sin_lectura' : comparacion.resultado
  // Si la lectura no confirma el voucher (o sigue leyendo), hay que declarar la revisión visual.
  const requiereRevision = Boolean(lecturaActual) && verificacionOcr !== 'coincide'

  async function confirmar() {
    if (paso !== 'verificacion' || enviando.current || incierto || fotoRechazada || (requiereRevision && !revisadoManual)) return
    const e = validar()
    if (Object.keys(e).length) {
      setErrores(e)
      setPaso('formulario')
      return
    }
    setErrores({})

    enviando.current = true
    setGuardando(true)
    let path = null
    try {
      if (fotoNueva) path = await operaciones.subir(fotoNueva.blob)
    } catch {
      setErrores({ foto: 'No se pudo subir la foto. Revisa tu conexión e inténtalo de nuevo.' })
      enviando.current = false
      setGuardando(false)
      return
    }
    const fotoHash = fotoNueva ? fotoNueva.hash : (previo?.fotoHash ?? null)
    const datos = { interes: interesValido ? interesNum : 0, fecha, medio, fotoPath: path, fotoHash, motivo: 'Corrección manual', verificacionOcr, numeroOperacion: pideOperacion ? operacionNormalizada : null }
    try {
      if (corrigiendo) await operaciones.corregir(previo.id, datos)
      else await operaciones.registrar(recibo.id, datos)
      await refrescarDatos({ silencioso: true })
    } catch (err) {
      // Número de operación repetido o inválido: el servidor lo rechazó, no hay nada incierto. Se vuelve al campo.
      if (/^operacion_/.test(err?.message ?? '')) {
        setErrores({ operacion: err.hint || 'Revisa el número de operación.' })
        setPaso('formulario')
        enviando.current = false
        setGuardando(false)
        return
      }
      setErrores({ general: 'No se pudo confirmar el pago. Actualiza la obligación y verifica su estado antes de intentar otra vez.' })
      setIncierto(true)
      enviando.current = false
      setGuardando(false)
      return
    }
    enviando.current = false
    setGuardando(false)
    setListo(true)
  }

  if (listo) {
    return (
      <Ventana abierta onCerrar={onCerrar} titulo={corrigiendo ? 'Pago corregido' : 'Pago registrado'}>
        <div className="flex flex-col items-center justify-center gap-4 py-6 text-center">
          <span className="grid h-20 w-20 place-items-center rounded-full bg-pag-bg text-pag-tx">
            <CheckCircle2 size={48} aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-bold">{corrigiendo ? 'Pago corregido' : 'Pago registrado'}</h2>
          {corrigiendo && (
            <p className="text-suave">
              Los datos del pago de <b className="text-tinta">{recibo.empresa}</b> se actualizaron.
            </p>
          )}
          <Boton variante="primario" grande onClick={onCerrar}>
            Listo
          </Boton>
        </div>
      </Ventana>
    )
  }

  const botonActualizar = incierto && <Boton onClick={async () => { await refrescarDatos({ silencioso: true }); onCerrar() }}>Actualizar estado</Boton>
  const enVerificacion = paso === 'verificacion'
  const tituloFormulario = corrigiendo ? 'Corregir pago' : 'Registrar pago'
  const tituloVerificacion = corrigiendo ? 'Revisar corrección' : 'Revisar pago'

  const formulario = (
    <>
      <h2 ref={tituloPaso} tabIndex={-1} className="text-2xl font-bold text-tinta outline-none">{tituloFormulario}</h2>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-brand/10 p-4">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold">{recibo.empresa}</p>
          <p className="text-sm text-suave">Vence {formatoFecha(recibo.fechaLimite)}</p>
        </div>
        <p className="text-xl font-bold text-brand">{formatoSoles(recibo.monto)}</p>
      </div>

      <div className="mt-5 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            etiqueta="Monto pagado"
            id="pago-monto"
            error={errores.monto}
            ayuda={corrigiendo ? 'El monto de un pago ya registrado no se puede modificar.' : esCuota ? 'Calculado automáticamente: cuota + mora/interés.' : 'Es el monto fijo del recibo.'}
          >
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-suave">S/</span>
              <input
                id="pago-monto"
                inputMode="decimal"
                value={totalPagado.toFixed(2)}
                disabled
                className={`${claseInput(errores.monto)} pl-11 bg-slate-900/[.05] cursor-not-allowed`}
              />
            </div>
          </Campo>
          <Campo etiqueta="Fecha de pago" id="pago-fecha" error={errores.fecha}>
            <input
              id="pago-fecha"
              type="date"
              min={fechaMinima}
              max={rango.max}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className={claseInput(errores.fecha)}
            />
          </Campo>
        </div>

        {esCuota && !corrigiendo && (
          <div className="rounded-2xl border border-borde p-4">
            <label className="flex cursor-pointer items-center gap-3 font-semibold">
              <input
                type="checkbox"
                checked={agregarInteres}
                onChange={(e) => setAgregarInteres(e.target.checked)}
                className="peer sr-only"
              />
              <span
                className={`relative inline-block h-7 w-12 shrink-0 rounded-full transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand/40 ${agregarInteres ? 'bg-brand' : 'bg-slate-300'}`}
                aria-hidden="true"
              >
                <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${agregarInteres ? 'left-6' : 'left-1'}`} />
              </span>
              Agregar mora/interés
            </label>
            {agregarInteres && (
              <div className="mt-4">
                <Campo
                  etiqueta="Mora o interés (opcional)"
                  id="pago-interes"
                  error={errores.interes}
                  ayuda="Se suma al monto de la cuota."
                >
                  <div className="relative">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-suave">S/</span>
                    <input
                      id="pago-interes"
                      autoComplete="new-password"
                      inputMode="decimal"
                      value={interes}
                      onChange={(e) => setInteres(soloMontoCuota(e.target.value))}
                      placeholder="0.00"
                      className={`${claseInput(errores.interes)} pl-11`}
                    />
                  </div>
                </Campo>
              </div>
            )}
          </div>
        )}

        {corrigiendo && esCuota && interesGuardado > 0 && (
          <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/[.04] px-4 py-3">
            <span className="text-suave">Mora o interés registrado</span>
            <span className="font-semibold">{formatoSoles(interesGuardado)}</span>
          </div>
        )}

        <fieldset>
          <legend className="mb-1.5 text-base font-semibold">Medio de pago</legend>
          <div role="radiogroup" aria-label="Medio de pago" className="flex flex-wrap gap-2">
            {MEDIOS.map((m) => (
              <Chip key={m} activo={medio === m} onClick={() => setMedio(m)} nota={m === ultimo ? 'Usado la última vez' : null}>
                {m}
              </Chip>
            ))}
          </div>
          {errores.medio && (
            <p role="alert" className="mt-1 text-sm font-semibold text-venc-tx">
              {errores.medio}
            </p>
          )}
        </fieldset>

        {/* Foto del voucher (obligatoria) */}
        <div>
          <p className="mb-1.5 text-base font-semibold" id="lbl-foto">
            Comprobante (PDF o imagen)
          </p>
          {vista || fotoGuardada ? (
            <div className="flex items-center gap-3 rounded-2xl border border-borde bg-slate-900/[.03] p-3">
              {vista && fotoNueva.blob.type !== 'application/pdf' ? <img src={vista} alt="Comprobante" className="h-24 w-24 shrink-0 rounded-xl border border-borde object-cover" /> : <span>Comprobante {vista ? 'seleccionado' : 'actual'}</span>}
              <Boton onClick={() => galeria.current?.click()} className="flex-1 !min-h-11">
                Corregir foto
              </Boton>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Boton onClick={() => camara.current?.click()} disabled={procesando}>
                {procesando ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />} Tomar foto
              </Boton>
              <Boton onClick={() => galeria.current?.click()} disabled={procesando}>
                <ImagePlus size={18} aria-hidden="true" /> Elegir archivo
              </Boton>
            </div>
          )}
          {errores.foto && (
            <p role="alert" className="mt-1 text-sm font-semibold text-venc-tx">
              {errores.foto}
            </p>
          )}
          {fotoRechazada && fotoGuardada && (
            <Boton onClick={mantenerFotoActual} className="mt-2 !min-h-11 w-full sm:w-auto">
              Mantener foto actual
            </Boton>
          )}
        </div>

        {/* N.° de operación del voucher (obligatorio salvo efectivo; no puede repetirse) */}
        {pideOperacion && (
          <Campo
            etiqueta="N.° de operación"
            id="pago-operacion"
            error={errores.operacion}
            ayuda={lecturaActual?.estado === 'leyendo' ? 'Leyendo el voucher para completarlo…' : 'Aparece en el voucher. Se completa solo al leerlo; corrígelo si no coincide.'}
          >
            <input
              id="pago-operacion"
              inputMode="text"
              autoComplete="off"
              maxLength={40}
              placeholder="Ej. 07766554"
              value={operacion}
              onChange={(e) => { operacionEditada.current = true; setOperacion(e.target.value.toUpperCase().replace(/[^A-Z0-9\s-]/g, '')) }}
              className={claseInput(errores.operacion)}
            />
          </Campo>
        )}

        {errores.general && (
          <p role="alert" className="rounded-xl border border-venc-bd bg-venc-bg px-4 py-3 font-semibold text-venc-tx">
            {errores.general}
          </p>
        )}

        {botonActualizar}
        <Boton variante="primario" grande onClick={revisar} disabled={guardando || procesando || fotoRechazada || incierto}>
          {corrigiendo ? 'Revisar corrección' : 'Revisar pago'}
        </Boton>
      </div>
    </>
  )

  // Datos a cotejar con el comprobante
  const prestamo = esCuota ? prestamos.find((p) => p.id === recibo.prestamoId) : null
  const proveedor = recibo.tipo === 'Proveedor' ? proveedores.find((p) => p.id === recibo.proveedorId) : null
  const cuotaTexto = textoCuota(recibo, prestamos)
  const mora = corrigiendo ? interesGuardado : interesValido ? interesNum : 0
  const archivoNuevo = fotoNueva
    ? { url: fotoNueva.vista, pdf: fotoNueva.blob.type === 'application/pdf', extension: fotoNueva.blob.type === 'application/pdf' ? 'pdf' : 'jpg' }
    : null
  const archivo = archivoNuevo ?? (guardado.situacion === 'listo' ? guardado.archivo : null)
  const altComprobante = `Comprobante del pago a ${recibo.empresa}`

  const verificacion = (
    <div className="voucher-check">
      <h2 ref={tituloPaso} tabIndex={-1} className="text-2xl font-bold text-tinta outline-none">{tituloVerificacion}</h2>
      <p className="mt-1 text-suave">Revisa que el comprobante coincida con estos datos antes de confirmar.</p>

      <div className="mt-4 grid gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <section aria-label="Comprobante" className="min-w-0">
          {archivo && !imagenFallida ? (
            <VistaComprobante archivo={archivo} alt={altComprobante} onError={() => (archivoNuevo ? setImagenFallida(true) : guardado.marcarNoDisponible())} className="[&_.voucher-actions]:mt-0" />
          ) : !archivoNuevo && guardado.situacion === 'cargando' && !imagenFallida ? (
            <p role="status" className="voucher-message mt-0">Cargando comprobante…</p>
          ) : (
            <p role="alert" className="voucher-message mt-0">No se pudo mostrar el comprobante. Vuelve y elige el archivo otra vez antes de confirmar.</p>
          )}
        </section>

        <section aria-label="Datos del pago" className="min-w-0">
          <dl className="rounded-2xl border border-borde bg-sup px-4 py-1">
            <Dato etiqueta="Tipo de obligación">{recibo.tipo || (esCuota ? 'Préstamo' : '—')}</Dato>
            <Dato etiqueta={esCuota ? 'Entidad del préstamo' : (NOMBRE_POR_TIPO[recibo.tipo] ?? 'Empresa')}>{recibo.empresa || prestamo?.entidad}</Dato>
            {recibo.codigo && <Dato etiqueta={esCuota ? 'Código de la cuota' : recibo.tipo === 'Servicio' ? 'Código o número de suministro' : 'Código'}>{recibo.codigo}</Dato>}
            {cuotaTexto && <Dato etiqueta="Cuota">{cuotaTexto}</Dato>}
            {recibo.titular && <Dato etiqueta="Titular">{recibo.titular}</Dato>}
            {recibo.concepto && <Dato etiqueta="Concepto">{recibo.concepto}</Dato>}
            {proveedor?.documento && <Dato etiqueta="RUC o documento">{proveedor.documento}</Dato>}
            <Dato etiqueta="Fecha de vencimiento">{formatoFecha(recibo.fechaLimite)}</Dato>
            <Dato etiqueta={esCuota ? 'Monto de la cuota' : 'Monto del recibo'}>{formatoSoles(montoBase)}</Dato>
            {mora > 0 && <Dato etiqueta="Mora o interés">{formatoSoles(mora)}</Dato>}
            <Dato etiqueta="Fecha de pago">{formatoFecha(fecha)}</Dato>
            <Dato etiqueta="Medio de pago">{medio}</Dato>
            {pideOperacion && <Dato etiqueta="N.° de operación">{operacionNormalizada}</Dato>}
            <Dato etiqueta="Total a registrar" destacado>{formatoSoles(totalPagado)}</Dato>
          </dl>
          <LecturaVoucher lectura={lecturaActual} comparacion={comparacion} esperado={esperado} />
          {requiereRevision && (
            <label className="voucher-ocr-confirm mt-3 flex items-start gap-2 rounded-xl border border-pend-bd bg-pend-bg px-3 py-2.5 text-sm font-semibold text-pend-tx">
              <input type="checkbox" className="mt-0.5" checked={revisadoManual} onChange={(e) => setRevisadoManual(e.target.checked)} disabled={guardando} />
              <span><AlertTriangle size={15} className="mr-1 inline" aria-hidden="true" />{lecturaActual.estado === 'leyendo' ? 'La lectura automática aún no termina. ' : verificacionOcr === 'discrepancia' ? 'La lectura automática encontró diferencias. ' : ''}Revisé el voucher y confirmo que corresponde a este pago.</span>
            </label>
          )}
        </section>
      </div>

      {(errores.foto || errores.general) && (
        <p role="alert" className="mt-4 rounded-xl border border-venc-bd bg-venc-bg px-4 py-3 font-semibold text-venc-tx">
          {errores.general || errores.foto}
        </p>
      )}

      <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-5 flex flex-col gap-2 border-t border-borde bg-sup2 px-5 py-4 sm:-mx-6 sm:-mb-6 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end sm:px-6">
        {botonActualizar}
        <Boton onClick={volverAlFormulario} disabled={guardando}>
          <ArrowLeft size={18} aria-hidden="true" /> Volver y corregir
        </Boton>
        <Boton variante="fantasma" onClick={cambiarComprobante} disabled={guardando}>
          <ImagePlus size={18} aria-hidden="true" /> Cambiar comprobante
        </Boton>
        <Boton variante="primario" grande onClick={confirmar} disabled={guardando || procesando || fotoRechazada || incierto || (requiereRevision && !revisadoManual)}>
          {guardando ? (
            <>
              <Loader2 size={20} className="animate-spin" aria-hidden="true" /> Guardando…
            </>
          ) : corrigiendo ? (
            'Guardar corrección'
          ) : (
            'Confirmar pago'
          )}
        </Boton>
      </div>
    </div>
  )

  return (
    <Ventana
      abierta
      onCerrar={guardando ? undefined : enVerificacion ? volverAlFormulario : onCerrar}
      titulo={enVerificacion ? tituloVerificacion : tituloFormulario}
      ancho={enVerificacion ? 'max-w-5xl' : 'max-w-lg'}
    >
      {/* Los selectores de archivo viven fuera de los pasos para que "Cambiar comprobante" pueda abrirlos. */}
      <input ref={camara} type="file" accept="image/*" capture="environment" className="hidden" onChange={elegirFoto} aria-labelledby="lbl-foto" />
      <input ref={galeria} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={elegirFoto} aria-labelledby="lbl-foto" />
      <p role="status" className="sr-only">{guardando ? 'Guardando…' : ''}</p>
      {enVerificacion ? verificacion : formulario}
    </Ventana>
  )
}
