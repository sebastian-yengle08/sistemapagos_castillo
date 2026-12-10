// HU-06: calendario mensual (pantalla principal de ambos perfiles).
import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight, CalendarOff, Clock, CheckCircle2, AlertCircle, Plus, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDatos } from '../data/useDatos'
import { Boton, EncabezadoPagina, Indicador, Insignia, Segmentado, Vacio, Ventana, claseBoton, tonoDeEstado } from '../components/ui'
import { iconoDeTipo } from '../components/ReciboFila'
import SelectorMes from '../components/SelectorMes'
import { estadoVisible } from '../utils/estado'
import { armar, diaSemanaLunes, diasDelMes, fechaLarga, formatoFecha, hoyISO, nombreDia, nombreMes, partes, FECHA_MINIMA, fechaMaxima } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'
import './operaciones.css'

const SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const FILTROS = [
  { valor: 'Todos', etiqueta: 'Todos' },
  { valor: 'Pendiente', etiqueta: 'Por vencer' },
  { valor: 'Vencido', etiqueta: 'Vencidos' },
]

// El calendario navega desde enero de 2026 hasta 24 años después de hoy.
const LIMITE_MIN = partes(FECHA_MINIMA)
const TOTAL_MIN = LIMITE_MIN.a * 12 + (LIMITE_MIN.m - 1)

export default function CalendarioPage() {
  const { recibos: todosLosRecibos } = useDatos()
  const recibos = useMemo(() => todosLosRecibos.filter((r) => r.estado !== 'Pagado'), [todosLosRecibos])
  const { perfil } = useAuth()
  const { state } = useLocation()
  const hoy = hoyISO()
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
  const [direccion, setDireccion] = useState('') // '' | 'next' | 'prev': sentido de la transición del mes

  const totalVista = vista.a * 12 + (vista.m - 1)
  const esMesActual = vista.a === h.a && vista.m === h.m
  const irA = (totalDestino) => {
    const total = Math.min(Math.max(totalDestino, TOTAL_MIN), TOTAL_MAX)
    if (total === totalVista) return
    setDireccion(total > totalVista ? 'next' : 'prev')
    setVista({ a: Math.floor(total / 12), m: (total % 12) + 1 })
    setDia(null)
  }
  const movimiento = (n) => irA(totalVista + n)
  const irHoy = () => irA(h.a * 12 + (h.m - 1))

  // Recibos agrupados por fecha límite
  const porFecha = useMemo(() => {
    const mapa = {}
    for (const r of recibos) (mapa[r.fechaLimite] ??= []).push(r)
    return mapa
  }, [recibos])

  // Solo CANTIDADES del mes que se está viendo (sin montos)
  const conteo = useMemo(() => {
    const c = { Pendiente: 0, Pagado: 0, Vencido: 0, 'Vence pronto': 0 }
    const prefijo = `${vista.a}-${String(vista.m).padStart(2, '0')}-`
    for (const r of recibos) if (r.fechaLimite.startsWith(prefijo)) c[estadoVisible(r, hoy)]++
    return c
  }, [recibos, vista, hoy])
  const totalMes = conteo.Pendiente + conteo.Vencido + conteo['Vence pronto']

  // Obligaciones del mes que se está viendo, según el filtro elegido
  const pagosMes = useMemo(() => {
    const prefijo = `${vista.a}-${String(vista.m).padStart(2, '0')}-`
    return recibos
      .filter((r) => r.fechaLimite.startsWith(prefijo) && (filtro === 'Todos' || estadoVisible(r, hoy) === filtro || (filtro === 'Pendiente' && estadoVisible(r, hoy) === 'Vence pronto')))
      .sort((a, b) => (a.fechaLimite < b.fechaLimite ? -1 : a.fechaLimite > b.fechaLimite ? 1 : 0))
  }, [recibos, vista, hoy, filtro])

  // Celdas del mes (con huecos al inicio según el día de la semana)
  const celdas = useMemo(() => {
    const vacias = diaSemanaLunes(vista.a, vista.m, 1)
    const total = diasDelMes(vista.a, vista.m)
    return [...Array(vacias).fill(null), ...Array.from({ length: total }, (_, i) => armar(vista.a, vista.m, i + 1))]
  }, [vista])

  const recibosDia = dia ? (porFecha[dia] ?? []) : []
  const totalDia = recibosDia.filter((r) => r.estado !== 'Pagado').reduce((t, r) => t + r.monto, 0) // solo lo que falta pagar

  // Resumen del día elegido y botón para agregar un recibo ese día (solo asistente)
  const resumenDia = dia && (
    <div className="calendar-day-summary">
      <span>
        <span className="calendar-day-dot" aria-hidden="true" /> {recibosDia.length} {recibosDia.length === 1 ? 'obligación programada' : 'obligaciones programadas'}
      </span>
      <span>
        Por pagar <b className="amount">{formatoSoles(totalDia)}</b>
      </span>
    </div>
  )
  const agregarDia = dia && perfil === 'asistente' && (
    <Link to={`/recibos/nuevo?fecha=${dia}`} className={claseBoton('primario', { grande: true, className: 'mt-4' })}>
      <Plus size={20} aria-hidden="true" /> Agregar obligación a este día
    </Link>
  )
  const listaDia = (
    <div className="mt-3 flex flex-col gap-2">
      {recibosDia.length === 0 ? <p className="calendar-day-empty">No hay obligaciones este día.</p> : recibosDia.map((r) => <ReciboDia key={r.id} r={r} hoy={hoy} alAbrir={() => { if (!esEscritorio()) setDia(null) }} />)}
    </div>
  )

  return (
    <div className="operations-page calendar-page">
      {state?.aviso && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl border border-pag-bd bg-pag-bg px-4 py-3 font-semibold text-pag-tx">
          <CheckCircle2 size={20} aria-hidden="true" /> {state.aviso}
        </p>
      )}
      <EncabezadoPagina titulo="Calendario" texto="Organiza las obligaciones impagas por fecha de vencimiento.">
        <div className="month-nav" role="group" aria-label="Mes visible">
          <button type="button" onClick={() => movimiento(-1)} disabled={totalVista <= TOTAL_MIN} aria-label="Mes anterior">
            <ChevronLeft size={20} />
          </button>
          <SelectorMes valor={`${vista.a}-${String(vista.m).padStart(2, '0')}`} minimo={FECHA_MINIMA.slice(0, 7)} maximo={fechaMaxima().slice(0, 7)} onCambio={(mes) => irA(Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1)} />
          <button type="button" onClick={() => movimiento(1)} disabled={totalVista >= TOTAL_MAX} aria-label="Mes siguiente">
            <ChevronRight size={20} />
          </button>
        </div>
        <Boton variante="secundario" onClick={irHoy} disabled={esMesActual} aria-label="Ir al mes actual">Hoy</Boton>
      </EncabezadoPagina>

      <div className="calendar-layout">
        <div className="min-w-0">
          {/* Contadores: solo cantidades del mes visto */}
          <div className="calendar-kpis" aria-label="Resumen del mes">
            <Indicador etiqueta="Obligaciones del mes" valor={totalMes} nota="Impagas con vencimiento en el mes" destacado indice={0} />
            <Indicador etiqueta="Pendientes" valor={conteo.Pendiente} tono="neutro" indice={1} />
            <Indicador etiqueta="Vencidas" valor={conteo.Vencido} tono={conteo.Vencido > 0 ? 'venc' : 'neutro'} indice={2} />
            <Indicador etiqueta="Vence pronto" valor={conteo['Vence pronto']} tono="pend" indice={3} />
          </div>

          {/* Cuadrícula del mes */}
          <section className="panel calendar-board reveal" style={{ '--i': 3 }} aria-label={`${nombreMes(vista.m)} ${vista.a}`}>
            <div className="calendar-weekdays" aria-hidden="true">
              {SEMANA.map((d) => <span key={d}>{d}</span>)}
            </div>
            <div className={`calendar-grid ${direccion ? `is-${direccion}` : ''}`} key={`${vista.a}-${vista.m}`}>
              {celdas.map((f, i) => {
                if (!f) return <div key={`v${i}`} className="calendar-cell is-blank" aria-hidden="true" />
                const lista = porFecha[f] ?? []
                const esHoy = f === hoy
                const elegido = f === dia
                const hayVencidas = lista.some((r) => estadoVisible(r, hoy) === 'Vencido')
                const n = partes(f).d
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setDia(f === dia ? null : f)}
                    aria-label={`${fechaLarga(f)}${esHoy ? ' (hoy)' : ''}: ${lista.length} ${lista.length === 1 ? 'obligación' : 'obligaciones'}`}
                    aria-pressed={elegido}
                    className={`calendar-cell ${esHoy ? 'is-today' : ''} ${f < hoy ? 'is-past' : ''} ${elegido ? 'is-selected' : ''} ${lista.length ? 'has-items' : ''}`}
                  >
                    <span className="calendar-cell-top">
                      <span className="calendar-day-number">{n}</span>
                      {lista.length > 0 && <span className="calendar-count" aria-hidden="true">{lista.length}</span>}
                    </span>
                    {/* Celular: puntos de color; escritorio: etiquetas con la empresa */}
                    <span className="calendar-dots" aria-hidden="true">
                      {lista.slice(0, 3).map((r) => <span key={r.id} className={tonoDeEstado(estadoVisible(r, hoy)).dot} />)}
                    </span>
                    <span className="calendar-tags">
                      {lista.slice(0, 2).map((r) => {
                        const estado = estadoVisible(r, hoy)
                        return (
                          <span key={r.id} className="calendar-tag" data-estado={estado} title={`${r.empresa} · ${formatoSoles(r.monto)} · ${estado}`}>
                            <span className={`calendar-tag-dot ${tonoDeEstado(estado).dot}`} aria-hidden="true" />
                            <span className="calendar-tag-text">{r.empresa}</span>
                          </span>
                        )
                      })}
                      {lista.length > 2 && <span className="calendar-more">+{lista.length - 2} más</span>}
                    </span>
                    {hayVencidas && <span className="sr-only">Incluye vencidas</span>}
                  </button>
                )
              })}
            </div>
            <div className="calendar-legend" aria-label="Significado de los colores">
              {['Pendiente', 'Vence pronto', 'Vencido'].map((e) => (
                <span key={e}><span className={`h-2.5 w-2.5 rounded-full ${tonoDeEstado(e).dot}`} aria-hidden="true" /> {e}</span>
              ))}
              <span><span className="calendar-legend-today" aria-hidden="true" /> Hoy</span>
            </div>
          </section>
          {totalMes === 0 && (
            <div className="mt-4">
              <Vacio compacto icono={CalendarOff} titulo="No hay obligaciones impagas este mes" texto="Cuando se registren obligaciones con vencimiento en este mes, aparecerán aquí." />
            </div>
          )}
        </div>

        {/* Columna derecha: día elegido (escritorio) + agenda del mes */}
        <aside className="calendar-side">
          {dia && (
            <section className="panel calendar-day-panel" aria-label={`Obligaciones del ${fechaLarga(dia)}`}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-lg font-bold">{fechaLarga(dia)}</p>
                  <p className="text-sm capitalize text-suave">{nombreDia(dia)}</p>
                </div>
                <button type="button" onClick={() => setDia(null)} aria-label="Cerrar día" className="rounded-full p-2 text-suave transition-colors hover:bg-sup3 hover:text-tinta">
                  <X size={20} />
                </button>
              </div>
              {resumenDia}
              {listaDia}
              {agregarDia}
            </section>
          )}
          <section className="panel calendar-agenda reveal" style={{ '--i': 4 }} aria-labelledby="agenda-mes">
            <div className="calendar-agenda-head">
              <div>
                <h2 id="agenda-mes">Agenda del mes</h2>
                <p>{pagosMes.length} {pagosMes.length === 1 ? 'obligación' : 'obligaciones'}</p>
              </div>
              <Segmentado
                etiqueta="Filtrar agenda por estado"
                opciones={FILTROS.map((f) => ({ ...f, cantidad: f.valor === 'Todos' ? totalMes : f.valor === 'Pendiente' ? conteo.Pendiente + conteo['Vence pronto'] : conteo[f.valor] }))}
                valor={filtro}
                onCambio={setFiltro}
              />
            </div>
            {pagosMes.length === 0 ? (
              <Vacio
                compacto
                icono={filtro === 'Pendiente' ? Clock : filtro === 'Vencido' ? AlertCircle : CalendarOff}
                titulo={filtro === 'Pendiente' ? 'Sin pendientes este mes' : filtro === 'Vencido' ? 'Sin vencidas este mes' : 'Sin obligaciones este mes'}
                texto={filtro === 'Vencido' ? 'No hay obligaciones impagas con fecha límite vencida en este mes.' : 'Cuando se registren obligaciones con vencimiento en este mes, aparecerán aquí.'}
              />
            ) : (
              <div className="calendar-agenda-list">
                {pagosMes.map((r) => (
                  <AgendaItem key={r.id} r={r} hoy={hoy} />
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      {/* Celular y tableta: hoja inferior con las obligaciones del día */}
      <Ventana abierta={!!dia && !esEscritorio()} onCerrar={() => setDia(null)} titulo="Obligaciones del día">
        {dia && (
          <>
            <p className="font-display text-xl font-bold">{fechaLarga(dia)}</p>
            <p className="text-sm capitalize text-suave">{nombreDia(dia)}</p>
            {resumenDia}
            {listaDia}
            {agregarDia}
          </>
        )}
      </Ventana>
    </div>
  )
}

/** El panel lateral del día solo existe desde 1440 px; en otros tamaños se usa la hoja inferior o el diálogo. */
function esEscritorio() {
  return typeof window !== 'undefined' && window.matchMedia('(min-width: 1440px)').matches
}

/** Fila de la agenda: dos líneas para que el beneficiario y el importe no compitan por el ancho. */
function AgendaItem({ r, hoy }) {
  const fondo = useLocation()
  const estado = estadoVisible(r, hoy)
  const Icono = iconoDeTipo(r.tipo)
  return (
    <Link to={`/recibos/${r.id}`} state={{ origen: '/calendario', fondo }} className="agenda-item">
      <span className={`agenda-icon ${estado === 'Vencido' ? 'is-overdue' : ''}`} aria-hidden="true"><Icono size={17} /></span>
      <span className="agenda-main">
        <span className="agenda-line">
          <strong>{r.empresa}</strong>
          <b className="amount">{formatoSoles(r.monto)}</b>
        </span>
        <span className="agenda-line">
          <small>Vence {formatoFecha(r.fechaLimite)}</small>
          <Insignia estado={estado} tamano="sm" />
        </span>
      </span>
    </Link>
  )
}

/** Obligación dentro del panel del día, con acceso al detalle. */
function ReciboDia({ r, hoy, alAbrir }) {
  const fondo = useLocation()
  const estado = estadoVisible(r, hoy)
  return (
    <div className="calendar-day-item">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold">{r.empresa}</p>
          <p className="text-sm text-suave">{r.codigo}</p>
        </div>
        <p className="amount font-bold">{formatoSoles(r.monto)}</p>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <Insignia estado={estado} tamano="sm" />
        <Link to={`/recibos/${r.id}`} state={{ origen: '/calendario', fondo }} onClick={alAbrir} className={claseBoton('secundario', { className: 'btn-compact' })}>
          Ver detalle
        </Link>
      </div>
    </div>
  )
}
