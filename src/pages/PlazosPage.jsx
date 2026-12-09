// Portada: "Plazos". Lo que hay que pagar, ordenado por cuánto falta, sobre una línea de tiempo.
import { useMemo } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import ReciboFila from '../components/ReciboFila'
import { usePrimeraVez } from '../utils/movimiento'
import { diasEntre, hoyISO, fechaLarga } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

const GRUPOS = [
  { id: 'vencidas', titulo: 'Vencidas', nota: 'ya pasó la fecha', color: 'bg-ember-smoke' },
  { id: 'hoy', titulo: 'Hoy', nota: 'vencen hoy', color: 'bg-obra' },
  { id: 'semana', titulo: 'Esta semana', nota: 'en los próximos 7 días', color: 'bg-white' },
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
      {/* Portada: un titular gigante y una línea de apoyo, centrados sobre el lienzo oscuro */}
      <section aria-label="Resumen" className="flex flex-col items-center px-2 pb-16 pt-8 text-center sm:pt-14">
        <p className="cuenta rounded-full border border-borde-fuerte bg-sup px-4 py-1.5 text-[0.82rem] text-suave">
          Total por pagar <b className="font-medium text-white">{formatoSoles(suma([...grupos.vencidas, ...grupos.hoy, ...grupos.semana, ...grupos.despues]))}</b>
        </p>
        <h1 key={cifra + frase} className="cuenta mt-8 text-[clamp(3.4rem,13vw,8.75rem)] font-bold leading-[0.9] tracking-[-0.021em] text-white" style={{ animationDelay: '80ms' }}>
          {cifra} {frase.toLowerCase()}
        </h1>
        <p className="cuenta mt-8 max-w-md text-[0.95rem] leading-relaxed text-suave" style={{ animationDelay: '180ms' }}>
          {detalle} <span className="text-terc">{fechaLarga(hoy)}.</span>
        </p>
      </section>

      {total === 0 ? (
        <div className="mt-10 flex items-center gap-3 rounded-[4px] border border-pag-bd bg-pag-bg p-5 text-pag-tx">
          <CheckCircle2 size={28} aria-hidden="true" />
          <p className="font-semibold">No hay nada pendiente. Cuando registres un recibo nuevo, aparecerá aquí.</p>
        </div>
      ) : (
        /* Línea de tiempo: el riel se dibuja una vez al entrar; cada grupo es una parada */
        <div className="relative mt-10 pl-7 sm:pl-10">
          <span className={`absolute bottom-2 left-[0.6rem] top-2 w-px bg-borde-fuerte sm:left-[0.95rem] ${primeraVez ? 'riel' : ''}`} aria-hidden="true" />
          {GRUPOS.filter((g) => grupos[g.id].length > 0).map((g) => (
            <section key={g.id} aria-label={g.titulo} className="relative mb-10 last:mb-0">
              <span className={`absolute -left-[1.55rem] top-1.5 h-3 w-3 border-2 border-fondo sm:-left-[2.3rem] sm:h-4 sm:w-4 ${g.color}`} aria-hidden="true" />
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
                <h2 className="text-[1.4rem] font-bold leading-none tracking-tight">{g.titulo}</h2>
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
