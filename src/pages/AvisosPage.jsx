// HU-13: vista completa de las notificaciones internas (no son notificaciones push).
// Se abre desde «Ver todas» en la campana. «Todos» muestra los grupos de siempre
// (vencidos, vence hoy, en 3 días, pendientes del mes); los demás filtros separan por mes.
import { useMemo, useState } from 'react'
import { AlertCircle, Clock, PartyPopper } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { EncabezadoPagina, Segmentado, TONOS, Vacio } from '../components/ui'
import ReciboFila from '../components/ReciboFila'
import { agruparAvisos } from '../utils/avisos'
import { estadoVisible } from '../utils/estado'
import { hoyISO, nombreMes, partes } from '../utils/fechas'
import './operaciones.css'

const GRUPOS = [
  { k: 'vencidos', t: 'Vencidas', tono: 'venc' },
  { k: 'hoy', t: 'Vencen hoy', tono: 'pend' },
  { k: 'tresDias', t: 'Próximos 3 días', tono: 'pend' },
  { k: 'mes', t: 'Pendientes del mes', tono: 'neutro' },
]

// Filtro → estado que se busca y textos cuando no hay resultados
const FILTROS = {
  Pendiente: { estado: 'Pendiente', icono: Clock, vacio: 'No hay obligaciones pendientes', texto: 'No queda ninguna obligación por pagar.' },
  Vencido: { estado: 'Vencido', icono: AlertCircle, vacio: 'No hay obligaciones vencidas', texto: 'No hay obligaciones impagas con la fecha límite vencida.' },
}

/** Agrupa las obligaciones por mes de su fecha límite: [{ clave: 'aaaa-mm', titulo: 'Octubre 2026', recibos: [...] }]. */
function agruparPorMes(lista) {
  const meses = new Map()
  for (const r of lista) {
    const { a, m } = partes(r.fechaLimite)
    const clave = `${a}-${String(m).padStart(2, '0')}`
    if (!meses.has(clave)) meses.set(clave, { clave, titulo: `${nombreMes(m)} ${a}`, recibos: [] })
    meses.get(clave).recibos.push(r)
  }
  const orden = (x, y) => (x < y ? -1 : x > y ? 1 : 0)
  const grupos = [...meses.values()].sort((x, y) => orden(x.clave, y.clave))
  grupos.forEach((g) => g.recibos.sort((x, y) => orden(x.fechaLimite, y.fechaLimite)))
  return grupos
}

function TituloGrupo({ id, tono, children, cantidad }) {
  return (
    <h2 id={id} className="alerts-group-title">
      <span className={`h-2.5 w-2.5 rounded-full ${TONOS[tono].dot}`} aria-hidden="true" />
      {children}
      <span className="alerts-group-count">{cantidad}</span>
    </h2>
  )
}

export default function AvisosPage() {
  const { recibos: todosLosRecibos } = useDatos()
  const recibos = useMemo(() => todosLosRecibos.filter((r) => r.estado !== 'Pagado'), [todosLosRecibos])
  const hoy = hoyISO()
  const [filtro, setFiltro] = useState('Todos') // Todos | Pendiente | Vencido
  const g = agruparAvisos(recibos, hoy)
  const f = FILTROS[filtro]

  const coincide = (r, estado) => estadoVisible(r, hoy) === estado || (estado === 'Pendiente' && estadoVisible(r, hoy) === 'Vence pronto')
  const meses = useMemo(() => (f ? agruparPorMes(recibos.filter((r) => coincide(r, f.estado))) : []), [recibos, hoy, f])
  const cantidad = meses.reduce((n, m) => n + m.recibos.length, 0)
  const conteoEstado = (estado) => recibos.filter((r) => coincide(r, estado)).length

  return (
    <div className="operations-page alerts-page">
      <EncabezadoPagina titulo="Notificaciones" texto="Vencimientos que requieren atención. Son avisos dentro de la aplicación; el envío al dispositivo aún no está implementado.">
        <Segmentado
          etiqueta="Filtrar notificaciones"
          valor={filtro}
          onCambio={setFiltro}
          opciones={[
            { valor: 'Todos', etiqueta: 'Todas', cantidad: g.total },
            { valor: 'Pendiente', etiqueta: 'Pendientes', cantidad: conteoEstado('Pendiente') },
            { valor: 'Vencido', etiqueta: 'Vencidas', cantidad: conteoEstado('Vencido') },
          ]}
        />
      </EncabezadoPagina>

      {f ? (
        cantidad === 0 ? (
          <Vacio icono={f.icono} titulo={f.vacio} texto={f.texto} />
        ) : (
          <div className="alerts-groups" key={filtro}>
            {meses.map((m, i) => (
              <section key={m.clave} aria-labelledby={`m-${m.clave}`} className="panel alerts-group reveal" style={{ '--i': i }}>
                <TituloGrupo id={`m-${m.clave}`} tono={f.estado === 'Vencido' ? 'venc' : 'neutro'} cantidad={m.recibos.length}>{m.titulo}</TituloGrupo>
                <div className="alerts-list">
                  {m.recibos.map((r) => <ReciboFila key={r.id} recibo={r} hoy={hoy} />)}
                </div>
              </section>
            ))}
          </div>
        )
      ) : g.total === 0 ? (
        <Vacio icono={PartyPopper} titulo="Estás al día" texto="No hay obligaciones impagas que requieran atención." />
      ) : (
        <div className="alerts-groups" key={filtro}>
          {GRUPOS.filter(({ k }) => g[k].length > 0).map(({ k, t, tono }, i) => (
            <section key={k} aria-labelledby={`g-${k}`} className="panel alerts-group reveal" style={{ '--i': i }}>
              <TituloGrupo id={`g-${k}`} tono={tono} cantidad={g[k].length}>{t}</TituloGrupo>
              <div className="alerts-list">
                {g[k].map((r) => <ReciboFila key={r.id} recibo={r} hoy={hoy} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
