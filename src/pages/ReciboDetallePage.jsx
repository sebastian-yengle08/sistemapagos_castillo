// Detalle de un recibo, como una página y no como una tarjeta: la empresa de titular, el monto a toda altura
// y los datos como un libro de filas. El pago realizado va debajo con su voucher.
// Asistente: Pendiente/Vencido → registrar pago, editar, eliminar. Pagado → corregir el pago.
// Cuotas de préstamo: no se editan ni eliminan. Gerente: solo consulta.
import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Wallet, FileX, Banknote, ZoomIn } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { useAuth } from '../context/AuthContext'
import { cuotaPendienteAnterior, eliminarRecibo } from '../data/store'
import { urlFotoValida } from '../data/persistencia'
import { Boton, Insignia, Ventana, Vacio } from '../components/ui'
import RegistrarPagoModal from '../components/RegistrarPagoModal'
import { estadoVisible } from '../utils/estado'
import { diasEntre, formatoFecha, hoyISO } from '../utils/fechas'
import { useMontadoConSalida } from '../utils/movimiento'
import { formatoSoles } from '../utils/dinero'
import { interesCuota } from '../utils/prestamos'

function Dato({ etiqueta, children }) {
  return (
    <div className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-baseline gap-4 border-b border-regla-fria/60 py-4 sm:grid-cols-[14rem_minmax(0,1fr)] sm:py-5">
      <dt className="text-sm text-terc">{etiqueta}</dt>
      <dd className="text-[1.1rem] sm:text-[1.4rem]">{children}</dd>
    </div>
  )
}

export default function ReciboDetallePage() {
  const { id } = useParams()
  const { recibos } = useDatos()
  const { perfil } = useAuth()
  const navegar = useNavigate()
  const { state } = useLocation()
  const [pagando, setPagando] = useState(false)
  const [corrigiendo, setCorrigiendo] = useState(false)
  const [eliminando, setEliminando] = useState(false)
  const [verFoto, setVerFoto] = useState(false) // foto del voucher en grande
  // La ventana de pago se mantiene montada un instante al cerrar, para que su animación de salida se vea
  const montadaPago = useMontadoConSalida(pagando)
  const montadaCorregir = useMontadoConSalida(corrigiendo)

  // Pantalla de la que se vino (inicio, panorama, préstamo, historial); por defecto el inicio
  const origen = state?.origen ?? '/'
  const volver = () => navegar(origen, { replace: true })
  // Recarga este mismo detalle reemplazando la entrada actual (no agrega historial del navegador)
  const recargarDetalle = (aviso) => navegar(`/recibos/${id}`, { replace: true, state: { origen, aviso } })

  const r = recibos.find((x) => x.id === id)
  if (!r) {
    return (
      <Vacio icono={FileX} titulo="No encontramos este recibo" texto="Es posible que ya haya sido eliminado.">
        <Link to="/" replace className="press mt-4 inline-flex min-h-12 items-center bg-brand px-5 text-sobre-brasa hover:bg-brand-dark">
          Ir al inicio
        </Link>
      </Vacio>
    )
  }

  const hoy = hoyISO()
  const estado = estadoVisible(r, hoy)
  const esAsistente = perfil === 'asistente'
  const esCuota = !!r.prestamoId
  const pagado = r.estado === 'Pagado'
  const cuotaPrevia = !pagado ? cuotaPendienteAnterior(r) : null // las cuotas se pagan en orden
  const interes = esCuota ? interesCuota(r) : 0
  const dias = diasEntre(hoy, r.fechaLimite)
  const nota = estado === 'Vencido' ? `Venció hace ${-dias} ${-dias === 1 ? 'día' : 'días'}` : estado === 'Pendiente' ? (dias === 0 ? 'Vence hoy' : `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`) : null

  return (
    <div>
      <button type="button" onClick={volver} className="press mt-6 inline-flex min-h-11 items-center gap-2 text-[0.8rem] uppercase tracking-[0.12em] text-suave hover:text-tinta">
        <ArrowLeft size={16} aria-hidden="true" /> Volver
      </button>

      {state?.aviso && (
        <p role="status" className="mt-3 flex items-center gap-2 text-pag-tx">
          <CheckCircle2 size={20} aria-hidden="true" /> {state.aviso}
        </p>
      )}

      <section aria-label="Resumen" className="pb-12 pt-8 sm:pb-16 sm:pt-12 lg:pl-[14%]">
        <p className="text-sm uppercase tracking-[0.12em] text-terc">{r.tipo} · <span className="font-mono normal-case tracking-normal">{r.codigo}</span></p>
        <h1 className="mt-3 text-[clamp(2.6rem,7.5vw,6.5rem)] tracking-[-0.02em]">
          <span className="linea" style={{ '--l': 0 }}><span>{r.empresa}</span></span>
        </h1>
        <p className="cuenta mt-8 text-[clamp(2.4rem,6vw,5rem)] leading-none tracking-[-0.02em]" style={{ animationDelay: '250ms' }}>{formatoSoles(r.monto)}</p>
        <div className="cuenta mt-5 flex flex-wrap items-center gap-x-4 gap-y-2" style={{ animationDelay: '320ms' }}>
          <Insignia estado={estado} />
          {nota && <span className={`text-[1.15rem] sm:text-[1.4rem] ${estado === 'Vencido' ? 'text-venc-tx' : 'text-suave'}`}>{nota}</span>}
        </div>
      </section>

      <div className="max-w-3xl lg:ml-[14%]">
        <dl className="border-t border-regla-fria/60">
          <Dato etiqueta="Fecha límite">{formatoFecha(r.fechaLimite)}</Dato>
          {r.titular && <Dato etiqueta="Titular">{r.titular}</Dato>}
          <Dato etiqueta="Tipo">{r.tipo}</Dato>
          {esCuota && <Dato etiqueta="Cuota de préstamo">{r.cuota}</Dato>}
        </dl>

        {/* Pago realizado (con la fecha real de pago) */}
        {r.pago && (
          <section aria-label="Pago realizado" className="mt-16">
            <h2 className="flex items-center gap-3 text-[1.15rem] uppercase tracking-[0.08em] text-pag-tx sm:text-[1.5rem]">
              <CheckCircle2 size={24} aria-hidden="true" /> Pago realizado
            </h2>
            <dl className="mt-2 border-t border-regla-fria/60">
              {esCuota && <Dato etiqueta="Monto de la cuota">{formatoSoles(r.monto)}</Dato>}
              {esCuota && interes > 0 && <Dato etiqueta="Mora o interés">{formatoSoles(interes)}</Dato>}
              <Dato etiqueta="Monto pagado">{formatoSoles(r.pago.monto)}</Dato>
              <Dato etiqueta="Medio de pago">{r.pago.medio}</Dato>
              <Dato etiqueta="Fecha de pago">{formatoFecha(r.pago.fecha)}</Dato>
            </dl>
            {/* Foto del voucher: se ve igual para asistente y gerente */}
            <div className="mt-6">
              <p className="mb-2 text-sm text-terc">Foto del voucher</p>
              {r.pago.foto && urlFotoValida(r.pago.foto) ? (
                <button type="button" onClick={() => setVerFoto(true)} className="group relative block overflow-hidden border border-regla-fria" aria-label="Ver la foto del voucher en grande">
                  <img src={r.pago.foto} alt="Voucher del pago" loading="lazy" className="h-48 w-full max-w-xs object-cover transition group-hover:opacity-90" />
                  <span className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-black/75 py-1 text-sm text-white">
                    <ZoomIn size={16} aria-hidden="true" /> Ver en grande
                  </span>
                </button>
              ) : (
                <p className="text-suave">{r.pago.foto ? 'La dirección de la foto no es válida.' : 'Este pago se registró sin foto del voucher.'}</p>
              )}
            </div>
          </section>
        )}

        {/* Acciones del asistente según el estado */}
        {esAsistente && (
          <div className="mt-14 flex flex-col gap-5">
            {!pagado && cuotaPrevia && (
              <p className="flex items-center gap-2 text-pend-tx">
                <Banknote size={20} aria-hidden="true" /> Primero hay que pagar la cuota {cuotaPrevia} de este préstamo.
              </p>
            )}
            {!pagado && !cuotaPrevia && (
              <Boton variante="primario" grande onClick={() => setPagando(true)}>
                <Wallet size={22} aria-hidden="true" /> Registrar pago
              </Boton>
            )}
            {pagado && (
              <p className="text-[1.15rem] sm:text-[1.4rem]">
                <button type="button" onClick={() => setCorrigiendo(true)} className="border-b border-tinta hover:text-suave">corregir el pago</button>
              </p>
            )}
            {!pagado && !esCuota && (
              <p className="flex flex-wrap gap-x-8 gap-y-2 text-[1.15rem] sm:text-[1.4rem]">
                <button type="button" onClick={() => navegar(`/recibos/${r.id}/editar`, { state: { origen } })} className="border-b border-tinta hover:text-suave">editar</button>
                <button type="button" onClick={() => setEliminando(true)} className="border-b border-venc-tx text-venc-tx hover:opacity-80">eliminar</button>
              </p>
            )}
            {esCuota && <p className="text-suave">Esta cuota viene de un préstamo: solo se puede pagar o corregir su pago.</p>}
            {pagado && !esCuota && <p className="text-suave">Un recibo pagado no se puede eliminar.</p>}
          </div>
        )}
      </div>

      {montadaPago && (
        <RegistrarPagoModal
          recibo={r}
          cerrando={!pagando}
          onCerrar={() => {
            setPagando(false)
            recargarDetalle()
          }}
        />
      )}
      {montadaCorregir && (
        <RegistrarPagoModal
          recibo={r}
          cerrando={!corrigiendo}
          modo="corregir"
          onCerrar={() => {
            setCorrigiendo(false)
            recargarDetalle()
          }}
        />
      )}

      {r.pago?.foto && urlFotoValida(r.pago.foto) && (
        <Ventana abierta={verFoto} onCerrar={() => setVerFoto(false)} titulo="Foto del voucher" ancho="max-w-2xl">
          <h2 className="mb-3 pr-10 text-2xl">Voucher de {r.empresa}</h2>
          <img src={r.pago.foto} alt="Voucher del pago" className="max-h-[70vh] w-full object-contain" />
          <a href={r.pago.foto} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-11 items-center text-tinta underline">
            Abrir imagen en otra pestaña
          </a>
        </Ventana>
      )}

      <Ventana abierta={eliminando} onCerrar={() => setEliminando(false)} titulo="Eliminar recibo">
        <h2 className="text-2xl">¿Está seguro de eliminar este recibo?</h2>
        <p className="mt-2 text-suave">
          Se eliminará el recibo de <b className="font-medium text-tinta">{r.empresa}</b> por {formatoSoles(r.monto)}. Esta acción no se puede deshacer.
        </p>
        <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Boton onClick={() => setEliminando(false)}>Cancelar</Boton>
          <Boton
            variante="peligro"
            onClick={() => {
              eliminarRecibo(r.id)
              navegar('/', { replace: true })
            }}
          >
            Sí, eliminar
          </Boton>
        </div>
      </Ventana>
    </div>
  )
}
