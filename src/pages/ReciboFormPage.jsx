// HU-01 Nuevo recibo, HU-04 Editar y HU-05 aviso de código repetido (solo asistente).
import { useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, AlertTriangle } from 'lucide-react'
import { Boton, Campo, Chip, Tarjeta, Ventana, claseInput } from '../components/ui'
import { TIPOS, LIMITE_MONTO, NOMBRE_MIN, NOMBRE_MAX, DIAS_MAXIMOS_RECIBO, CODIGO_MAX } from '../config/constantes'
import { buscarDuplicado, operaciones, refrescarDatos, obtenerRecibo } from '../data/datosReales'
import { useDatos } from '../data/useDatos'
import { formatoFecha, hoyISO, fechaReal } from '../utils/fechas'
import { formatoSoles, leerMonto } from '../utils/dinero'
import { soloLetras, soloLetrasNumeros, soloMontoCuota, soloCodigo, codigoValido, limpiarNombre, errorDeRuc } from '../utils/validacion'

export default function ReciboFormPage() {
  const { id } = useParams()
  const navegar = useNavigate()
  const editando = !!id
  const [consulta] = useSearchParams()
  const { state } = useLocation()
  const origen = state?.origen // pantalla de la que se vino (se conserva al volver al detalle)
  const hoy = hoyISO() // fecha de hoy en Lima
  // La fecha límite va desde el inicio del año hasta 40 días después de hoy, al crear y al editar.
  // Una fecha ya pasada se acepta con aviso: el recibo queda como Vencido.
  const [original] = useState(() => (id ? obtenerRecibo(id) : null))
  const { recibos, proveedores = [] } = useDatos()
  const enVivo = id ? recibos.find((r) => r.id === id) : null // el recibo tal como está AHORA (otro dispositivo pudo cambiarlo)
  // Los préstamos se registran en su propia sección (menú Préstamos), no como recibo suelto.
  // Al editar, el tipo no se puede cambiar: cada tipo tiene su propio formato de código y sus reglas.
  const tiposDisponibles = editando && original ? [original.tipo] : TIPOS.filter((t) => t !== 'Préstamo')

  // Al crear un recibo se empieza con Servicio para que el código aplique su límite desde el inicio.
  const [tipo, setTipo] = useState(original?.tipo ?? 'Servicio')
  const [empresa, setEmpresa] = useState(original?.empresa ?? '')
  const [concepto, setConcepto] = useState(original?.concepto ?? '')
  const [proveedorId, setProveedorId] = useState(original?.proveedorId || '')
  const [titular, setTitular] = useState(original?.titular ?? '')
  const [codigo, setCodigo] = useState(original?.codigo ?? '')
  const [fecha, setFecha] = useState(() => {
    if (original) return original.fechaLimite
    const deCalendario = consulta.get('fecha')
    return fechaReal(deCalendario) ? deCalendario : hoy
  })
  const [monto, setMonto] = useState(original ? original.monto.toFixed(2) : '')
  const [errores, setErrores] = useState({})
  const [duplicado, setDuplicado] = useState(null)
  const [avisos, setAvisos] = useState([]) // advertencias que la persona puede aceptar ("Guardar igual")
  const [guardando, setGuardando] = useState(false)
  const enviando = useRef(false)

  // El campo cambia de nombre y de formato según el tipo de recibo
  const esProveedor = tipo === 'Proveedor'
  const esImpuesto = tipo === 'Impuesto'
  const etiquetaEmpresa = esProveedor ? 'Razón Social / RUC' : esImpuesto ? 'Entidad' : 'Empresa'
  const etiquetaFecha = 'Fecha límite'
  const placeholderEmpresa = esProveedor ? 'Ej.: Distribuidora ABC 20123456789' : esImpuesto ? 'Ej.: SUNAT, Municipalidad' : 'Ej.: SEDALIB'
  const ayudaEmpresa = esProveedor
    ? 'Solo letras, números y espacios. Si escribes el RUC, debe tener 11 dígitos y ser válido.'
    : 'Solo letras y signos de nombre. No se permiten números.'
  const limpiarEmpresa = (valor) => valor

  const placeholderCodigo = esProveedor ? 'Ej.: F001000231' : esImpuesto ? 'Ej.: 0621' : 'Ej.: 20250412'

  // Las cuotas de préstamo y los recibos pagados no se editan; tampoco uno que otro dispositivo ya pagó o eliminó
  const bloqueo = !editando
    ? null
    : !original
      ? ['No encontramos esta obligación', 'Es posible que ya haya sido eliminada.']
      : original.prestamoId
        ? ['Las cuotas de un préstamo no se pueden editar', 'Solo se pagan o corrigen desde su detalle.']
        : original.estado === 'Pagado'
          ? ['Una obligación pagada no se puede editar', 'Corrige el pago desde su detalle.']
          : !enVivo
            ? ['Esta obligación ya no existe', 'Se eliminó desde otro dispositivo mientras la editabas.']
            : enVivo.estado === 'Pagado'
              ? ['Esta obligación se acaba de pagar', 'Otro dispositivo la pagó mientras la editabas, así que ya no se puede editar. Corrige el pago desde su detalle.']
              : null
  if (bloqueo) {
    return (
      <Tarjeta className="mx-auto max-w-lg p-6 text-center">
        <p className="text-lg font-bold">{bloqueo[0]}</p>
        <p className="mt-1 text-suave">{bloqueo[1]}</p>
        <Link to={enVivo ? `/recibos/${id}` : '/deudas'} replace state={{ origen }} className="mt-4 inline-flex min-h-12 items-center rounded-full bg-brand px-5 font-semibold text-white">
          Volver
        </Link>
      </Tarjeta>
    )
  }

  function validar() {
    const e = {}
    if (!tipo) e.tipo = 'Elige el tipo de obligación.'
    const nombreEmpresa = limpiarNombre(empresa)
    if (!nombreEmpresa) e.empresa = esProveedor ? 'Escribe la razón social o el RUC.' : esImpuesto ? 'Escribe el nombre de la entidad.' : 'Escribe el nombre de la empresa.'
    else if (!/[a-zA-Z0-9áéíóúÁÉÍÓÚñÑüÜ]/.test(nombreEmpresa)) e.empresa = 'Escribe un nombre válido.'
    // Un recibo antiguo sin titular puede seguir sin él; uno nuevo (o que ya lo tiene) lo necesita
    const nombreTitular = limpiarNombre(titular)
    if (!nombreTitular) {
      if (editando && original.titular) e.titular = 'Escribe el nombre del titular.'
    }
    if (!codigo.trim()) e.codigo = 'Escribe el código de la obligación.'
    else if (codigo.trim().length > CODIGO_MAX) e.codigo = `El código no puede tener más de ${CODIGO_MAX} caracteres.`
    else if (codigo.trim() && !codigoValido(codigo)) e.codigo = 'Escribe un código válido: letras, números y - _ / .'
    if (!fecha) e.fecha = 'Elige la fecha límite de pago.'
    else if (!fechaReal(fecha)) e.fecha = 'Elige una fecha válida.'
    const m = leerMonto(monto)
    if (monto.trim() === '') e.monto = 'Escribe el monto total.'
    else if (!(m > 0)) e.monto = 'Escribe un monto válido, mayor a cero.'
    else if (m > LIMITE_MONTO) e.monto = 'El monto no puede superar S/ 9,999,999,999.99 (10 dígitos enteros).'
    setErrores(e)
    return Object.keys(e).length === 0
  }

  // Advertencia que no impide guardar, pero conviene confirmar
  function advertencias() {
    const lista = []
    if (fecha < hoy && !(editando && fecha === original.fechaLimite)) lista.push(`La fecha límite (${formatoFecha(fecha)}) ya pasó: la obligación quedará como vencida.`)
    return lista
  }

  // Muestra el motivo REAL por el que el store no guardó (junto al campo que corresponde)
  async function guardar(confirmado = false) {
    if (enviando.current) return
    if (!validar()) return
    const datos = {
      tipo,
      empresa,
      concepto,
      proveedorId: tipo === 'Proveedor' ? proveedorId || null : null,
      titular,
      codigo: codigo.trim(),
      fechaLimite: fecha,
      monto: leerMonto(monto),
    }
    // El código identifica al voucher: no puede repetirse en otro recibo. Al editar solo se
    // comprueba si se cambió el código (los recibos antiguos pueden tener códigos repetidos).
    const codigoCambio = !editando || codigo.trim().toLowerCase() !== original.codigo.trim().toLowerCase()
    const previo = codigoCambio && codigo.trim() ? buscarDuplicado({ codigo }, editando ? id : null) : null
    if (previo) return setDuplicado(previo)
    if (!confirmado) {
      const lista = advertencias()
      if (lista.length) return setAvisos(lista)
    }
    enviando.current = true
    setGuardando(true)
    try {
      if (editando) await operaciones.editar(id, original.version, datos)
      else await operaciones.crear(datos)
      await refrescarDatos({ silencioso: true })
      navegar(editando ? `/recibos/${id}` : (origen || '/deudas'), { replace: true, state: { origen, aviso: 'Cambios guardados' } })
    } catch {
      setErrores({ general: 'No se pudo guardar. Actualiza los datos y vuelve a intentarlo.' })
    } finally { enviando.current = false; setGuardando(false) }
  }

  // Abierto desde un botón con pantalla de fondo: el formulario se muestra como ventana emergente.
  const enVentana = !!state?.fondo
  const cerrarFormulario = () => navegar(editando ? `/recibos/${id}` : (origen || '/deudas'), { replace: true, state: { origen } })
  const titulo = editando ? 'Editar obligación' : 'Nueva obligación'

  const formulario = (
      <form
        noValidate
        autoComplete="off"
        onSubmit={(e) => {
          e.preventDefault()
          guardar()
        }}
        className={enVentana ? "mt-5 flex flex-col gap-5" : "mt-5 flex flex-col gap-5 rounded-2xl border border-borde bg-sup p-4 sm:p-6"}
      >
        <fieldset>
          <legend className="mb-1.5 text-base font-semibold">Tipo de obligación</legend>
          <div role="radiogroup" aria-label="Tipo de obligación" className="flex flex-wrap gap-2">
            {tiposDisponibles.map((t) => (
              <Chip key={t} activo={tipo === t} onClick={() => !editando && setTipo(t)}>
                {t}
              </Chip>
            ))}
          </div>
          {editando && <p className="mt-1 text-sm text-suave">El tipo de una obligación no se puede cambiar.</p>}
          {errores.tipo && (
            <p role="alert" className="mt-1 text-sm font-semibold text-venc-tx">
              {errores.tipo}
            </p>
          )}
        </fieldset>

        {esProveedor && <div><label htmlFor="proveedor-select" className="mb-1.5 block font-semibold">Proveedor registrado</label><select id="proveedor-select" className={claseInput()} value={proveedorId} onChange={(e) => { setProveedorId(e.target.value); setEmpresa(proveedores.find((p) => p.id === e.target.value)?.nombre || '') }}><option value="">Selecciona un proveedor</option>{proveedores.filter(p => p.activo || (editando && p.id === original?.proveedorId)).map((p) => <option key={p.id} value={p.id} disabled={!p.activo}>{p.nombre}{!p.activo ? ' (inactivo)' : ''}</option>)}</select></div>}
        {esProveedor && <Campo etiqueta="Concepto (opcional)" id="f-concepto"><input id="f-concepto" value={concepto} onChange={(e) => setConcepto(e.target.value)} className={claseInput()} placeholder="Ej.: Materiales de construcción" /></Campo>}
        <Campo etiqueta={etiquetaEmpresa} id="f-empresa" error={errores.empresa}>
          <input
            id="f-empresa"
            autoComplete="off"
            maxLength={NOMBRE_MAX}
            value={empresa}
            onChange={(e) => { setEmpresa(limpiarEmpresa(e.target.value)); setProveedorId('') }}
            onBlur={() => setEmpresa(limpiarNombre(empresa))} // un solo espacio entre palabras
            placeholder={placeholderEmpresa}
            className={claseInput(errores.empresa)}
          />
        </Campo>
        <Campo etiqueta="Nombre del titular" id="f-titular" error={errores.titular} ayuda="Persona o empresa titular; admite tildes y signos habituales, como los puntos de S.A.C.">
          <input
            id="f-titular"
            autoComplete="off"
            maxLength={NOMBRE_MAX}
            value={titular}
            onChange={(e) => setTitular(soloLetras(e.target.value))}
            onBlur={() => setTitular(limpiarNombre(titular))} // un solo espacio entre palabras
            placeholder="Ej.: Juan Pérez Castillo"
            className={claseInput(errores.titular)}
          />
        </Campo>
        <Campo etiqueta="Código de la obligación" id="f-codigo" error={errores.codigo}>
          <input
            id="f-codigo"
            autoComplete="off"
            maxLength={CODIGO_MAX}
            value={codigo}
            onChange={(e) => setCodigo(soloCodigo(e.target.value).slice(0, CODIGO_MAX))}
            placeholder={placeholderCodigo}
            className={claseInput(errores.codigo)}
          />
        </Campo>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo
            etiqueta={etiquetaFecha}
            id="f-fecha"
            error={errores.fecha}
          >
            <input id="f-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={claseInput(errores.fecha)} />
          </Campo>
          <Campo etiqueta="Monto total" id="f-monto" error={errores.monto}>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-suave">S/</span>
              <input id="f-monto" autoComplete="new-password" inputMode="decimal" value={monto} onChange={(e) => setMonto(soloMontoCuota(e.target.value))} placeholder="0.00" className={`${claseInput(errores.monto)} pl-11`} />
            </div>
          </Campo>
        </div>

        {errores.general && (
          <p role="alert" className="rounded-xl border border-venc-bd bg-venc-bg px-4 py-3 font-semibold text-venc-tx">
            {errores.general}
          </p>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Boton onClick={() => navegar(editando ? `/recibos/${id}` : (origen || '/deudas'), { replace: true, state: { origen } })}>Cancelar</Boton>
          <Boton variante="primario" type="submit" disabled={guardando} className="sm:min-w-56">
            {editando ? 'Guardar cambios' : 'Guardar obligación'}
          </Boton>
        </div>
      </form>
  )

  const dialogos = (<>

      {/* HU-05: aviso de código repetido */}
      <Ventana abierta={!!duplicado} onCerrar={() => setDuplicado(null)} titulo={duplicado?.estado === 'Pagado' ? 'El código ingresado ya está registrado' : 'Este código ya está registrado'}>
        {duplicado?.estado === 'Pagado' ? (
          <>
            <h2 className="text-xl font-bold">El código ingresado ya está registrado</h2>
            <div className="mt-5 flex justify-end">
              <Boton variante="primario" onClick={() => setDuplicado(null)}>Entendido</Boton>
            </div>
          </>
        ) : duplicado && (
          <>
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-pend-bg text-pend-tx">
                <AlertTriangle size={26} aria-hidden="true" />
              </span>
              <h2 className="text-xl font-bold">Este código ya está registrado</h2>
            </div>
            <p className="mt-3 text-suave">Ya existe una obligación con el mismo código:</p>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl bg-slate-900/[.04] p-4">
              <dt className="text-suave">{duplicado.tipo === 'Proveedor' ? 'Razón Social / RUC' : duplicado.tipo === 'Impuesto' ? 'Entidad' : 'Empresa'}</dt>
              <dd className="font-semibold">{duplicado.empresa}</dd>
              <dt className="text-suave">Código</dt>
              <dd className="font-semibold">{duplicado.codigo}</dd>
              <dt className="text-suave">Fecha límite</dt>
              <dd className="font-semibold">{formatoFecha(duplicado.fechaLimite)}</dd>
              <dt className="text-suave">Monto</dt>
              <dd className="font-semibold">{formatoSoles(duplicado.monto)}</dd>
            </dl>
            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Boton variante="primario" onClick={() => setDuplicado(null)}>
                Entendido
              </Boton>
            </div>
          </>
        )}
      </Ventana>

      {/* Advertencia: fecha pasada */}
      <Ventana abierta={avisos.length > 0} onCerrar={() => setAvisos([])} titulo="Revisa estos datos">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-pend-bg text-pend-tx">
            <AlertTriangle size={26} aria-hidden="true" />
          </span>
          <h2 className="text-xl font-bold">Revisa estos datos</h2>
        </div>
        <ul className="mt-3 flex list-disc flex-col gap-2 pl-5 text-suave">
          {avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Boton
            onClick={() => {
              setAvisos([])
              guardar(true)
            }}
          >
            Guardar igual
          </Boton>
          <Boton variante="primario" onClick={() => setAvisos([])}>
            Revisar
          </Boton>
        </div>
      </Ventana>
  </>)

  if (enVentana) {
    return (
      <>
        <Ventana abierta={!duplicado && avisos.length === 0} onCerrar={guardando ? undefined : cerrarFormulario} titulo={titulo} ancho="max-w-2xl">
          <h2 className="text-2xl font-bold">{titulo}</h2>
          {formulario}
        </Ventana>
        {dialogos}
      </>
    )
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link to={editando ? `/recibos/${id}` : (origen || '/deudas')} replace state={{ origen }} className="mb-3 inline-flex min-h-12 items-center gap-1 font-semibold text-brand">
        <ArrowLeft size={20} aria-hidden="true" /> Volver
      </Link>
      <h1 className="text-2xl font-bold sm:text-3xl">{titulo}</h1>
      {formulario}
      {dialogos}
    </div>
  )
}
