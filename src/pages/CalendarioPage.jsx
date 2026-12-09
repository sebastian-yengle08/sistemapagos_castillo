// HU-06: calendario mensual (pantalla principal de ambos perfiles).
import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { ChevronLeft, ChevronRight, CalendarOff, Clock, CheckCircle2, AlertCircle, X } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { Boton, Insignia, Tarjeta, Vacio, Ventana } from '../components/ui'
import ReciboFila from '../components/ReciboFila'
import { estadoVisible } from '../utils/estado'
import { usePrimeraVez } from '../utils/movimiento'
import { armar, diaSemanaLunes, diasDelMes, fechaLarga, hoyISO, nombreDia, nombreMes, partes, FECHA_MINIMA, fechaMaxima, fechaMaximaRecibo } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

const SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
// El calendario solo muestra deudas por pagar: las ya pagadas no se ven (salvo en el reporte mensual).
const MARCA = { Pendiente: 'border-l-[#d9921c]', Vencido: 'border-l-[#c8372a]' }
const PUNTO = { Pendiente: 'bg-[#d9921c]', Vencido: 'bg-[#c8372a]' }

// El calendario navega desde enero de 2026 hasta 24 años después de hoy.
const LIMITE_MIN = partes(FECHA_MINIMA)
const TOTAL_MIN = LIMITE_MIN.a * 12 + (LIMITE_MIN.m - 1)

/** Contador del resumen: una cifra grande en la serif de la marca y una franja del color del estado. */
function Contador({ titulo, valor, barra, texto }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-borde bg-sup px-5 py-3.5 shadow-[0_1px_0_rgba(11,13,16,.03),0_2px_8px_-3px_rgba(11,13,16,.07)] sm:py-4">
      <span className={`absolute inset-y-0 left-0 w-1.5 ${barra}`} aria-hidden="true" />
      <p className="font-display text-4xl font-semibold leading-none sm:text-5xl">{valor}</p>
      <p className={`mt-2 text-[0.72rem] font-bold uppercase tracking-[0.1em] ${texto}`}>{titulo}</p>
    </div>
  )
}

/** Título pequeño de una sección de la lista, con su cantidad. */
function Subtitulo({ children, cantidad, alerta }) {
  return (
    <h3 className={`mb-2 flex items-center gap-2 text-[0.72rem] font-bold uppercase tracking-[0.1em] ${alerta ? 'text-venc-tx' : 'text-suave'}`}>
      {children}
      <span className="rounded-md bg-tinta/5 px-1.5 py-0.5 text-[0.7rem] text-suave">{cantidad}</span>
    </h3>
  )
}

export default function CalendarioPage() {
  const { recibos } = useDatos()
  const { perfil } = useAuth()
  const { state } = useLocation()
  const primeraVez = usePrimeraVez()
  const hoy = hoyISO()
  const fechaMaxRecibo = fechaMaximaRecibo() // los recibos nuevos no pueden vencer después de hoy + 40 días
  const h = partes(hoy)
  const limiteMax = partes(fechaMaxima())
  const TOTAL_MAX = limiteMax.a * 12 + (limiteMax.m - 1)
  const [vista, setVista] = useState(() => {
    const total = h.a * 12 + (h.m - 1)
    const acotado = Math.min(Math.max(total, TOTAL_MIN), TOTAL_MAX)
    return { a: Math.floor(acotado / 12), m: (acotado % 12) + 1 }
  })
  const [dia, setDia] = useState(null) // día tocado (aaaa-mm-dd)
  const [filtro, setFiltro] = useState('Todos') // Todos | Pendiente | Vencido

  const totalVista = vista.a * 12 + (vista.m - 1)
  const movimiento = (n) => {
    const total = Math.min(Math.max(totalVista + n, TOTAL_MIN), TOTAL_MAX)
    setVista({ a: Math.floor(total / 12), m: (total % 12) + 1 })
    setDia(null)
  }
  const irHoy = () => {
    const total = Math.min(Math.max(h.a * 12 + (h.m - 1), TOTAL_MIN), TOTAL_MAX)
    setVista({ a: Math.floor(total / 12), m: (total % 12) + 1 })
    setDia(null)
  }

  // Solo las deudas por pagar: las ya pagadas no se ven aquí
  const deudas = useMemo(() => recibos.filter((r) => r.estado !== 'Pagado'), [recibos])

  // Deudas agrupadas por fecha límite (para la cuadrícula y el panel del día)
  const porFecha = useMemo(() => {
    const mapa = {}
    for (const r of deudas) (mapa[r.fechaLimite] ??= []).push(r)
    return mapa
  }, [deudas])

  // Lo que se ve al mirar un mes: las deudas sin pagar de ese mes MÁS las de meses anteriores que siguen sin pagarse
  const inicioMes = armar(vista.a, vista.m, 1)
  const finMes = armar(vista.a, vista.m, diasDelMes(vista.a, vista.m))
  const visibles = useMemo(
    () => deudas.filter((r) => r.fechaLimite <= finMes).sort((a, b) => (a.fechaLimite < b.fechaLimite ? -1 : a.fechaLimite > b.fechaLimite ? 1 : 0)),
    [deudas, finMes],
  )

  // Solo CANTIDADES de lo que se ve (sin montos)
  const conteo = useMemo(() => {
    const c = { Pendiente: 0, Vencido: 0 }
    for (const r of visibles) c[estadoVisible(r, hoy)]++
    return c
  }, [visibles, hoy])

  // La lista de la derecha, según el filtro elegido, separada en "meses anteriores" y "este mes"
  const lista = useMemo(() => visibles.filter((r) => filtro === 'Todos' || estadoVisible(r, hoy) === filtro), [visibles, hoy, filtro])
  const anteriores = lista.filter((r) => r.fechaLimite < inicioMes)
  const delMes = lista.filter((r) => r.fechaLimite >= inicioMes)

  // Celdas del mes (con huecos al inicio según el día de la semana)
  const celdas = useMemo(() => {
    const vacias = diaSemanaLunes(vista.a, vista.m, 1)
    const total = diasDelMes(vista.a, vista.m)
    return [...Array(vacias).fill(null), ...Array.from({ length: total }, (_, i) => armar(vista.a, vista.m, i + 1))]
  }, [vista])

  const recibosDia = dia ? (porFecha[dia] ?? []) : []
  const totalDia = recibosDia.reduce((t, r) => t + r.monto, 0) // todo lo que se ve ya es lo que falta pagar

  // Resumen del día elegido y botón para agregar un recibo ese día (solo asistente)
  const resumenDia = dia && (
    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-borde bg-sup3 px-4 py-3">
      <span className="flex items-center gap-2 text-sm font-semibold">
        <span className="h-2 w-2 rounded-full bg-brand" aria-hidden="true" /> {recibosDia.length} {recibosDia.length === 1 ? 'deuda por pagar' : 'deudas por pagar'}
      </span>
      <span className="text-sm text-suave">
        Por pagar: <b className="text-base font-semibold text-tinta">{formatoSoles(totalDia)}</b>
      </span>
    </div>
  )
  const agregarDia = dia && dia >= hoy && dia <= fechaMaxRecibo && perfil === 'asistente' && (
    <Link
      to={`/recibos/nuevo?fecha=${dia}`}
      className="press mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-brand font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(11,13,16,.3)] hover:bg-brand-dark"
    >
      <Plus size={20} aria-hidden="true" /> Agregar recibo a este día
    </Link>
  )
  const avisoFecha = dia && dia > fechaMaxRecibo && perfil === 'asistente' && (
    <p className="mt-3 rounded-xl border border-dashed border-borde-fuerte bg-tinta/[.03] px-4 py-3 text-center text-sm text-suave">
      Solo puedes registrar recibos con fecha hasta el {fechaLarga(fechaMaxRecibo)}.
    </p>
  )

  const panelDia = dia && (
    <Tarjeta className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-display text-2xl font-semibold leading-tight">{fechaLarga(dia)}</p>
          <p className="mt-0.5 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-suave">{nombreDia(dia)}</p>
        </div>
        <button type="button" onClick={() => setDia(null)} aria-label="Cerrar" className="press hidden rounded-full p-2 text-suave hover:bg-tinta/5 hover:text-tinta xl:block">
          <X size={20} />
        </button>
      </div>
      {resumenDia}
      <div className="mt-3 flex flex-col gap-2">
        {recibosDia.length === 0 ? (
          <p className="rounded-xl bg-tinta/[.04] p-4 text-center text-suave">No hay deudas por pagar este día.</p>
        ) : (
          recibosDia.map((r) => <ReciboDia key={r.id} r={r} hoy={hoy} />)
        )}
      </div>
      {agregarDia}
      {avisoFecha}
    </Tarjeta>
  )

  // Índice global de cada fila para el escalonado de entrada (solo la primera vez)
  const indiceDe = (i) => (primeraVez ? i : undefined)

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0">
        {state?.aviso && (
          <p role="status" className="entra mb-4 flex items-center gap-2 rounded-xl border border-pag-bd bg-pag-bg px-4 py-3 font-semibold text-pag-tx">
            <CheckCircle2 size={20} aria-hidden="true" /> {state.aviso}
          </p>
        )}
        {/* Navegación de mes */}
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-suave">Calendario</p>
            <h1 className="mt-1 text-[1.9rem] leading-none sm:text-5xl">
              {nombreMes(vista.m)} <span className="font-normal text-suave">{vista.a}</span>
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center overflow-hidden rounded-xl border border-borde-fuerte bg-sup">
              <button type="button" onClick={() => movimiento(-1)} disabled={totalVista <= TOTAL_MIN} aria-label="Mes anterior" className="press grid h-11 w-11 place-items-center hover:bg-sup3 disabled:cursor-not-allowed disabled:opacity-40">
                <ChevronLeft size={20} />
              </button>
              <span className="h-5 w-px bg-borde" aria-hidden="true" />
              <button type="button" onClick={() => movimiento(1)} disabled={totalVista >= TOTAL_MAX} aria-label="Mes siguiente" className="press grid h-11 w-11 place-items-center hover:bg-sup3 disabled:cursor-not-allowed disabled:opacity-40">
                <ChevronRight size={20} />
              </button>
            </div>
            <Boton onClick={irHoy}>Hoy</Boton>
          </div>
        </div>

        {/* Contadores: solo cantidades de las deudas por pagar (del mes visto y de meses anteriores) */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4" aria-label="Resumen de deudas por pagar">
          <Contador titulo="Pendientes" valor={conteo.Pendiente} barra="bg-[#d9921c]" texto="text-pend-tx" />
          <Contador titulo="Vencidos" valor={conteo.Vencido} barra="bg-[#c8372a]" texto="text-venc-tx" />
        </div>

        {/* Cuadrícula del mes */}
        <Tarjeta className="mt-5 overflow-hidden">
          <div className="grid grid-cols-7 border-b border-borde bg-sup3/70 text-center text-[0.7rem] font-bold uppercase tracking-[0.1em] text-suave">
            {SEMANA.map((d) => (
              <div key={d} className="py-2.5">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {celdas.map((f, i) => {
              if (!f) return <div key={`v${i}`} className="min-h-14 bg-transparent sm:min-h-28 sm:border-b sm:border-r sm:border-borde sm:bg-tinta/[.03]" />
              const lista = porFecha[f] ?? []
              const esHoy = f === hoy
              const elegido = f === dia
              const n = partes(f).d
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setDia(f)}
                  aria-label={`${fechaLarga(f)}: ${lista.length} ${lista.length === 1 ? 'deuda por pagar' : 'deudas por pagar'}`}
                  className={`press flex min-h-14 flex-col items-center gap-1 rounded-2xl p-1 text-left hover:bg-sup3 sm:min-h-28 sm:items-stretch sm:rounded-none sm:border-b sm:border-r sm:border-borde sm:p-1.5 ${elegido ? 'bg-brand/[.07] ring-1 ring-inset ring-brand' : ''}`}
                >
                  <span className={`grid h-7 w-7 place-items-center self-center rounded-full text-[0.85rem] font-semibold sm:self-start ${esHoy ? 'bg-brand text-white' : 'text-tinta'}`}>{n}</span>
                  {/* Celular: puntos de color; escritorio: etiquetas con la empresa */}
                  <span className="flex flex-wrap justify-center gap-1 sm:hidden">
                    {lista.slice(0, 4).map((r) => (
                      <span key={r.id} className={`h-2 w-2 rounded-full ${PUNTO[estadoVisible(r, hoy)]}`} />
                    ))}
                  </span>
                  <span className="hidden flex-col gap-1 sm:flex">
                    {lista.slice(0, 2).map((r) => (
                      <span key={r.id} className={`truncate rounded-[5px] border-l-[3px] bg-sup3 px-1.5 text-[0.72rem] font-medium leading-5 text-tinta ${MARCA[estadoVisible(r, hoy)]}`}>
                        {r.empresa}
                      </span>
                    ))}
                    {lista.length > 2 && <span className="px-1 text-[0.72rem] font-semibold text-suave">+{lista.length - 2} más</span>}
                  </span>
                </button>
              )
            })}
          </div>
          <div className="flex justify-center gap-5 border-t border-borde p-3 text-sm text-suave sm:hidden" aria-label="Significado de los colores">
            {['Pendiente', 'Vencido'].map((e) => (
              <span key={e} className="flex items-center gap-1.5">
                <span className={`h-2.5 w-2.5 rounded-full ${PUNTO[e]}`} aria-hidden="true" /> {e}
              </span>
            ))}
          </div>
        </Tarjeta>
        {visibles.length === 0 && (
          <div className="mt-5">
            <Vacio icono={CalendarOff} titulo="No hay deudas por pagar" texto="No hay deudas sin pagar en este mes ni de meses anteriores. Las ya pagadas se ven en el reporte mensual." />
          </div>
        )}
      </div>

      {/* Columna derecha: día elegido (escritorio) + deudas por pagar (de meses anteriores y de este mes) */}
      <aside className="flex flex-col gap-5">
        <div className="hidden xl:block">{panelDia}</div>
        <section aria-labelledby="pagos-mes">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="pagos-mes" className="font-display text-2xl font-semibold">
              Deudas por pagar
            </h2>
            <select
              value={filtro}
              onChange={(e) => setFiltro(e.target.value)}
              aria-label="Filtrar deudas por estado"
              className="h-11 rounded-xl border border-borde-fuerte bg-sup px-3 text-sm font-semibold text-tinta outline-none transition-[border-color,box-shadow] duration-150 focus:border-brand focus:ring-4 focus:ring-brand/15"
            >
              <option value="Todos">Todos</option>
              <option value="Pendiente">Pendientes</option>
              <option value="Vencido">Vencidos</option>
            </select>
          </div>
          {lista.length === 0 ? (
            <Vacio
              icono={filtro === 'Pendiente' ? Clock : filtro === 'Vencido' ? AlertCircle : CalendarOff}
              titulo={filtro === 'Pendiente' ? 'No hay deudas pendientes' : filtro === 'Vencido' ? 'No hay deudas vencidas' : 'No hay deudas por pagar'}
              texto={filtro === 'Pendiente' ? 'No quedan deudas por pagar con fecha por venir.' : filtro === 'Vencido' ? 'No hay deudas sin pagar con la fecha límite vencida.' : 'No hay deudas sin pagar en este mes ni de meses anteriores.'}
            />
          ) : (
            <div className="flex flex-col gap-5 xl:max-h-[32rem] xl:overflow-y-auto xl:overscroll-contain xl:pr-2">
              {anteriores.length > 0 && (
                <div>
                  <Subtitulo cantidad={anteriores.length} alerta>
                    De meses anteriores
                  </Subtitulo>
                  <div className="flex flex-col gap-2">
                    {anteriores.map((r, i) => (
                      <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={indiceDe(i)} />
                    ))}
                  </div>
                </div>
              )}
              {delMes.length > 0 && (
                <div>
                  <Subtitulo cantidad={delMes.length}>De {nombreMes(vista.m)}</Subtitulo>
                  <div className="flex flex-col gap-2">
                    {delMes.map((r, i) => (
                      <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={indiceDe(anteriores.length + i)} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </aside>

      {/* Celular: hoja inferior con los recibos del día */}
      <div className="xl:hidden">
        <Ventana abierta={!!dia} onCerrar={() => setDia(null)} titulo="Recibos del día">
          {dia && (
            <>
              <p className="font-display text-2xl font-semibold leading-tight">{fechaLarga(dia)}</p>
              <p className="mt-0.5 text-[0.72rem] font-bold uppercase tracking-[0.1em] text-suave">{nombreDia(dia)}</p>
              {resumenDia}
              <div className="mt-3 flex flex-col gap-2">
                {recibosDia.length === 0 ? <p className="rounded-xl bg-tinta/[.04] p-4 text-center text-suave">No hay deudas por pagar este día.</p> : recibosDia.map((r) => <ReciboDia key={r.id} r={r} hoy={hoy} />)}
              </div>
              {agregarDia}
              {avisoFecha}
            </>
          )}
        </Ventana>
      </div>
    </div>
  )
}

/** Recibo dentro del panel del día, con botón "Ver detalle". */
function ReciboDia({ r, hoy }) {
  const estado = estadoVisible(r, hoy)
  return (
    <div className="rounded-xl border border-borde bg-sup p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.empresa}</p>
          <p className="truncate font-mono text-[0.78rem] text-suave">{r.codigo}</p>
        </div>
        <p className="text-[1.02rem] font-semibold">{formatoSoles(r.monto)}</p>
      </div>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <Insignia estado={estado} />
        <Link
          to={`/recibos/${r.id}`}
          state={{ origen: '/' }}
          className="press inline-flex min-h-11 items-center rounded-xl border border-borde-fuerte bg-sup px-4 text-sm font-semibold text-tinta hover:bg-sup3"
        >
          Ver detalle
        </Link>
      </div>
    </div>
  )
}
