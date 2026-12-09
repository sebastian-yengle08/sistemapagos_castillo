// Historial (gerente): un libro por día. La fecha va en una columna lateral grande y cada movimiento es una fila con su hora.
// Solo lectura: sin filtros ni buscador. Arriba, el reporte mensual por correo.
import { useMemo } from 'react'
import { History } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import { Vacio } from '../components/ui'
import ReporteMensual from '../components/ReporteMensual'
import { fechaLarga, fechaLimaDeInstante, horaLima, hoyISO, nombreDia, sumarDias } from '../utils/fechas'

const ACCION = {
  crear: 'Nuevo recibo',
  editar: 'Edición',
  eliminar: 'Eliminado',
  pago: 'Pago',
  prestamo: 'Préstamo',
  'corregir-pago': 'Corrección',
}

function tituloDia(fecha, hoy) {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, -1)) return 'Ayer'
  return nombreDia(fecha).replace(/^./, (c) => c.toUpperCase())
}

export default function HistorialPage() {
  const { historial } = useDatos()
  const hoy = hoyISO()

  // Agrupa por día (hora de Lima), de lo más reciente a lo más antiguo
  const grupos = useMemo(() => {
    const orden = [...historial].sort((a, b) => (a.ts < b.ts ? 1 : -1))
    const mapa = new Map()
    for (const e of orden) {
      const f = fechaLimaDeInstante(e.ts)
      if (!mapa.has(f)) mapa.set(f, [])
      mapa.get(f).push(e)
    }
    return [...mapa.entries()]
  }, [historial])

  const deHoy = grupos.find(([f]) => f === hoy)?.[1].length ?? 0

  return (
    <div>
      <section aria-label="Resumen" className="pb-14 pt-10 sm:pb-20 sm:pt-16">
        <div className="lg:pl-[14%]">
          <h1 className="text-[clamp(2.9rem,9.4vw,8.5rem)] tracking-[-0.02em]">
            <span className="linea" style={{ '--l': 0 }}><span>Todo lo que</span></span>
            <span className="linea" style={{ '--l': 1 }}><span>se hizo</span></span>
          </h1>
        </div>
        <p className="cuenta mt-8 max-w-[34rem] text-[1.15rem] leading-[1.25] tracking-[-0.01em] sm:text-[1.6rem] lg:ml-[50%]" style={{ animationDelay: '300ms' }}>
          {historial.length === 0
            ? 'Cuando se use el sistema, cada acción quedará anotada aquí.'
            : `${historial.length} ${historial.length === 1 ? 'movimiento anotado' : 'movimientos anotados'}, ${deHoy} de hoy. Lo más reciente va primero.`}
        </p>
      </section>

      <div className="mb-16 max-w-[40rem] lg:ml-[14%]">
        <ReporteMensual />
      </div>

      {grupos.length === 0 ? (
        <Vacio icono={History} titulo="Aún no hay movimientos" texto="Cuando se use el sistema, las acciones aparecerán aquí." />
      ) : (
        <div className="border-t border-regla-fria/60">
          {grupos.map(([fecha, lista]) => (
            <section key={fecha} aria-label={tituloDia(fecha, hoy)} className="grid gap-x-10 border-b border-regla-fria/60 py-10 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:py-14">
              <div className="mb-6 lg:mb-0">
                <h2 className="text-[2.2rem] leading-none tracking-[-0.02em] lg:text-[3.4rem]">{tituloDia(fecha, hoy)}</h2>
                <p className="mt-2 text-sm text-terc">{fechaLarga(fecha)}</p>
              </div>
              <ol>
                {lista.map((e) => (
                  <li key={e.id} className="grid grid-cols-[5.2rem_minmax(0,1fr)] gap-x-4 border-t border-borde py-4 first:border-t-0 first:pt-0 sm:grid-cols-[6.2rem_minmax(0,1fr)_auto] sm:gap-x-6">
                    <span className="whitespace-nowrap font-mono text-sm text-terc">{horaLima(e.ts)}</span>
                    <span className="min-w-0">
                      <span className="block text-[1.05rem] leading-snug sm:text-[1.3rem]">{e.texto}</span>
                      <span className="mt-1 block text-xs uppercase tracking-[0.08em] text-terc">{ACCION[e.accion] ?? 'Movimiento'}</span>
                    </span>
                    <span className="col-start-2 mt-2 text-xs uppercase tracking-[0.08em] text-suave sm:col-start-3 sm:mt-0 sm:text-right">{e.perfil}</span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
