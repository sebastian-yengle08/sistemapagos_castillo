// HU-13: avisos dentro del sistema (no son notificaciones push).
// "Todos" muestra los avisos de siempre (vence hoy, en 3 días, vencidos, pendientes del mes).
// Los demás filtros revisan TODOS los recibos del sistema y los separan por mes.
import { useMemo, useState } from 'react'
import { AlertCircle, Clock, PartyPopper } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { Vacio } from '../components/ui'
import ReciboFila from '../components/ReciboFila'
import { agruparAvisos } from '../utils/avisos'
import { estadoVisible } from '../utils/estado'
import { usePrimeraVez } from '../utils/movimiento'
import { hoyISO, nombreMes, partes } from '../utils/fechas'

const GRUPOS = [
  { k: 'hoy', t: 'Vence hoy', punto: 'bg-[#d9921c]', titulo: 'text-tinta' },
  { k: 'tresDias', t: 'Vence en 3 días', punto: 'bg-brand', titulo: 'text-tinta' },
  { k: 'vencidos', t: 'Vencidos', punto: 'bg-[#c8372a]', titulo: 'text-venc-tx' },
  { k: 'mes', t: 'Pendientes del mes', punto: 'bg-terc', titulo: 'text-tinta' },
]

// Filtro → estado que se busca y textos de "no hay". Los pagados no se muestran: solo van en el reporte mensual.
const FILTROS = {
  Pendiente: { estado: 'Pendiente', icono: Clock, vacio: 'No hay pagos pendientes', texto: 'No queda ningún recibo por pagar.' },
  Vencido: { estado: 'Vencido', icono: AlertCircle, vacio: 'No hay pagos vencidos', texto: 'No hay recibos sin pagar con la fecha límite vencida.' },
}

/** Agrupa los recibos por mes de su fecha límite, del más antiguo al más nuevo: [{ clave: 'aaaa-mm', titulo: 'Octubre 2026', recibos: [...] }]. */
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

/** Cabecera de una sección: nombre y cantidad. */
function Encabezado({ id, children, cantidad, punto, clase = 'text-tinta' }) {
  return (
    <h2 id={id} className={`mb-2.5 flex items-center gap-2.5 font-display text-xl font-semibold ${clase}`}>
      {punto && <span className={`h-2.5 w-2.5 rounded-full ${punto}`} aria-hidden="true" />}
      {children}
      <span className="rounded-md bg-tinta/5 px-1.5 py-0.5 font-sans text-[0.72rem] font-bold text-suave">{cantidad}</span>
    </h2>
  )
}

export default function AvisosPage() {
  const { recibos } = useDatos()
  const primeraVez = usePrimeraVez()
  const hoy = hoyISO()
  const [filtro, setFiltro] = useState('Todos') // Todos | Pendiente | Vencido
  const g = agruparAvisos(recibos, hoy)
  const f = FILTROS[filtro]

  const meses = useMemo(() => (f ? agruparPorMes(recibos.filter((r) => estadoVisible(r, hoy) === f.estado)) : []), [recibos, hoy, f])
  const cantidad = meses.reduce((n, m) => n + m.recibos.length, 0)

  // Posición global de cada fila para el escalonado de entrada (solo la primera vez que se ve la pantalla)
  let contador = 0
  const indice = () => (primeraVez ? contador++ : undefined)

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[0.72rem] font-bold uppercase tracking-[0.12em] text-suave">Avisos</p>
          <h1 className="mt-1 text-4xl leading-none sm:text-5xl">{f ? (filtro === 'Vencido' ? 'Vencidos' : 'Pendientes') : 'Lo que necesita atención'}</h1>
          <p className="mt-2 text-suave">{f ? 'Todos los recibos del sistema, separados por mes.' : 'Recibos que vencen hoy, pronto o que ya vencieron.'}</p>
        </div>
        <select
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          aria-label="Filtrar avisos por estado"
          className="h-11 rounded-xl border border-borde-fuerte bg-sup px-3 text-sm font-semibold text-tinta outline-none transition-[border-color,box-shadow] duration-150 focus:border-brand focus:ring-4 focus:ring-brand/15"
        >
          <option value="Todos">Todos</option>
          <option value="Pendiente">Pendientes</option>
          <option value="Vencido">Vencidos</option>
        </select>
      </div>

      {f ? (
        cantidad === 0 ? (
          <div className="mt-6">
            <Vacio icono={f.icono} titulo={f.vacio} texto={f.texto} />
          </div>
        ) : (
          <div className="mt-7 flex flex-col gap-8">
            {meses.map((m) => (
              <section key={m.clave} aria-labelledby={`m-${m.clave}`}>
                <Encabezado id={`m-${m.clave}`} cantidad={m.recibos.length}>
                  {m.titulo}
                </Encabezado>
                <div className="flex flex-col gap-2">
                  {m.recibos.map((r) => (
                    <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={indice()} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )
      ) : g.total === 0 ? (
        <div className="mt-6">
          <Vacio icono={PartyPopper} titulo="Estás al día" texto="No hay avisos" />
        </div>
      ) : (
        <div className="mt-7 flex flex-col gap-8">
          {GRUPOS.filter(({ k }) => g[k].length > 0).map(({ k, t, punto, titulo }) => (
            <section key={k} aria-labelledby={`g-${k}`}>
              <Encabezado id={`g-${k}`} cantidad={g[k].length} punto={punto} clase={titulo}>
                {t}
              </Encabezado>
              <div className="flex flex-col gap-2">
                {g[k].map((r) => (
                  <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={indice()} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
