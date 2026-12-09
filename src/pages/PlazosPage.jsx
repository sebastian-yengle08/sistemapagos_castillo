// Portada: "Plazos". Lo que hay que pagar, ordenado por cuánto falta, sobre una línea de tiempo.
import { useMemo } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import ReciboFila from '../components/ReciboFila'
import { usePrimeraVez } from '../utils/movimiento'
import { diasEntre, hoyISO, fechaLarga } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

const GRUPOS = [
  { id: 'vencidas', titulo: 'Vencidas', nota: 'ya pasó la fecha', color: 'bg-venc-tx' },
  { id: 'hoy', titulo: 'Hoy', nota: 'vencen hoy', color: 'bg-obra' },
  { id: 'semana', titulo: 'Esta semana', nota: 'en los próximos 7 días', color: 'bg-brand' },
  { id: 'despues', titulo: 'Más adelante', nota: 'a más de 7 días', color: 'bg-borde-fuerte' },
]

const suma = (l) => l.reduce((t, r) => t + (Number(r.monto) || 0), 0)

export default function PlazosPage() {
  const { recibos } = useDatos()
  const primeraVez = usePrimeraVez(1100)
  const hoy = hoyISO()

  const grupos = useMemo(() => {
    const g = { vencidas: [], hoy: [], semana: [], despues: [] }
    for (const r of recibos) {
      if (r.estado === 'Pagado') continue // lo pagado no se ve; solo sale en el reporte mensual
      const d = diasEntre(hoy, r.fechaLimite)
      if (d < 0) g.vencidas.push(r)
      else if (d === 0) g.hoy.push(r)
      else if (d <= 7) g.semana.push(r)
      else g.despues.push(r)
    }
    Object.values(g).forEach((l) => l.sort((a, b) => (a.fechaLimite < b.fechaLimite ? -1 : 1)))
    return g
  }, [recibos, hoy])

  const total = grupos.vencidas.length + grupos.hoy.length + grupos.semana.length + grupos.despues.length
  const proximo = grupos.vencidas[0] ?? grupos.hoy[0] ?? grupos.semana[0] ?? grupos.despues[0]

  // Titular de la portada: lo más urgente, dicho con una cifra grande
  let cifra = '0'
  let frase = 'Todo al día'
  let detalle = 'No hay deudas por pagar.'
  let urgente = false
  if (grupos.vencidas.length) {
    cifra = String(grupos.vencidas.length)
    frase = grupos.vencidas.length === 1 ? 'Deuda vencida' : 'Deudas vencidas'
    detalle = `${formatoSoles(suma(grupos.vencidas))} en atraso. La más antigua venció hace ${-diasEntre(hoy, grupos.vencidas[0].fechaLimite)} días.`
    urgente = true
  } else if (grupos.hoy.length) {
    cifra = String(grupos.hoy.length)
    frase = grupos.hoy.length === 1 ? 'Vence hoy' : 'Vencen hoy'
    detalle = `${formatoSoles(suma(grupos.hoy))} por pagar antes de que acabe el día.`
  } else if (proximo) {
    const d = diasEntre(hoy, proximo.fechaLimite)
    cifra = String(d)
    frase = d === 1 ? 'Día para el próximo plazo' : 'Días para el próximo plazo'
    detalle = `${proximo.empresa}, ${formatoSoles(proximo.monto)}.`
  }

  let indice = 0
  return (
    <div className="mx-auto max-w-5xl">
      {/* Portada: la cifra manda */}
      <section aria-label="Resumen" className={`relative overflow-hidden rounded-[4px] ${urgente ? 'bg-brand-darker text-white' : 'bg-brand text-white'}`}>
        <div className={urgente ? 'peligro h-3 w-full' : 'h-3 w-full bg-obra'} aria-hidden="true" />
        <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-[auto_1fr_auto] lg:items-end lg:gap-10">
          <p key={cifra} className="cuenta font-display text-[7.5rem] font-black leading-[0.8] text-obra sm:text-[10rem]" aria-hidden="true">
            {cifra}
          </p>
          <div>
            <h1 className="text-[2.4rem] text-white sm:text-[3.4rem]">{frase}</h1>
            <p className="mt-2 max-w-md text-white/75">{detalle}</p>
            <p className="mt-3 text-sm text-white/55">{fechaLarga(hoy)}</p>
          </div>
          <div className="flex flex-col items-start gap-1 border-white/20 lg:items-end lg:border-l lg:pl-8">
            <span className="text-xs font-bold uppercase tracking-[0.08em] text-white/60">Total por pagar</span>
            <span className="font-display text-5xl font-extrabold leading-none text-white">{formatoSoles(suma([...grupos.vencidas, ...grupos.hoy, ...grupos.semana, ...grupos.despues]))}</span>
          </div>
        </div>
      </section>

      {total === 0 ? (
        <div className="mt-10 flex items-center gap-3 rounded-[4px] border border-pag-bd bg-pag-bg p-5 text-pag-tx">
          <CheckCircle2 size={28} aria-hidden="true" />
          <p className="font-semibold">No hay nada pendiente. Cuando registres un recibo nuevo, aparecerá aquí.</p>
        </div>
      ) : (
        /* Línea de tiempo: el riel se dibuja una vez al entrar; cada grupo es una parada */
        <div className="relative mt-10 pl-7 sm:pl-10">
          <span className={`absolute bottom-2 left-[0.6rem] top-2 w-[3px] bg-brand sm:left-[0.95rem] ${primeraVez ? 'riel' : ''}`} aria-hidden="true" />
          {GRUPOS.filter((g) => grupos[g.id].length > 0).map((g) => (
            <section key={g.id} aria-label={g.titulo} className="relative mb-10 last:mb-0">
              <span className={`absolute -left-[1.55rem] top-1.5 h-4 w-4 border-[3px] border-fondo sm:-left-[2.3rem] sm:h-5 sm:w-5 ${g.color}`} aria-hidden="true" />
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
                <h2 className="font-display text-3xl font-extrabold uppercase leading-none">{g.titulo}</h2>
                <span className="text-sm text-suave">
                  {grupos[g.id].length} {grupos[g.id].length === 1 ? 'deuda' : 'deudas'} · {formatoSoles(suma(grupos[g.id]))}
                </span>
              </div>
              <div className="flex flex-col gap-2.5">
                {grupos[g.id].map((r) => (
                  <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={primeraVez ? Math.min(indice++, 8) : undefined} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
