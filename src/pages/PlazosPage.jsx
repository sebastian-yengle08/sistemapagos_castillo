// Inicio: un titular desplazado que dice lo más urgente, un párrafo de apoyo a la derecha y,
// debajo, el libro de plazos: filas con solo una línea fina, agrupadas por urgencia.
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2 } from 'lucide-react'
import { useDatos } from '../data/useDatos'
import ReciboFila from '../components/ReciboFila'
import { Cristal } from '../components/Cristal'
import { usePrimeraVez } from '../utils/movimiento'
import { diasEntre, hoyISO, fechaLarga } from '../utils/fechas'
import { formatoSoles } from '../utils/dinero'

const GRUPOS = [
  { id: 'vencidas', titulo: 'Vencidas' },
  { id: 'hoy', titulo: 'Vencen hoy' },
  { id: 'semana', titulo: 'Esta semana' },
  { id: 'despues', titulo: 'Más adelante' },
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

  const todas = [...grupos.vencidas, ...grupos.hoy, ...grupos.semana, ...grupos.despues]
  const proximo = todas[0]

  // Titular en dos líneas: la primera con la cifra, la segunda con lo que significa
  let linea1 = 'Todo'
  let linea2 = 'al día'
  let detalle = 'No hay deudas por pagar. Cuando se registre un recibo nuevo, aparecerá aquí.'
  if (grupos.vencidas.length) {
    const n = grupos.vencidas.length
    linea1 = `${n} ${n === 1 ? 'deuda' : 'deudas'}`
    linea2 = n === 1 ? 'vencida' : 'vencidas'
    detalle = `${formatoSoles(suma(grupos.vencidas))} en atraso. La más antigua venció hace ${-diasEntre(hoy, grupos.vencidas[0].fechaLimite)} días, y quedan ${formatoSoles(suma(todas))} por pagar en total.`
  } else if (grupos.hoy.length) {
    const n = grupos.hoy.length
    linea1 = `${n} ${n === 1 ? 'deuda' : 'deudas'}`
    linea2 = n === 1 ? 'vence hoy' : 'vencen hoy'
    detalle = `${formatoSoles(suma(grupos.hoy))} por pagar antes de que acabe el día, de ${formatoSoles(suma(todas))} en total.`
  } else if (proximo) {
    const d = diasEntre(hoy, proximo.fechaLimite)
    linea1 = `${d} ${d === 1 ? 'día' : 'días'}`
    linea2 = 'para el próximo plazo'
    detalle = `${proximo.empresa}, ${formatoSoles(proximo.monto)}. En total hay ${formatoSoles(suma(todas))} por pagar.`
  }

  let indice = 0
  return (
    <div>
      {/* Apertura: titular desplazado un cuarto hacia la derecha, vidrio detrás y apoyo en la mitad */}
      <section aria-label="Resumen" className="relative pb-20 pt-10 sm:pb-28 sm:pt-16 lg:min-h-[34rem]">
        <Cristal className="absolute -right-6 top-0 w-[15rem] opacity-90 sm:right-[2%] sm:top-2 sm:w-[24rem] lg:w-[27rem]" />
        <div className="relative lg:pl-[14%]">
          <h1 key={linea1 + linea2} className="text-[clamp(2.9rem,9.4vw,8.5rem)] tracking-[-0.02em]">
            <span className="linea" style={{ '--l': 0 }}><span>{linea1}</span></span>
            <span className="linea" style={{ '--l': 1 }}><span>{linea2}</span></span>
          </h1>
        </div>
        <div className="relative mt-10 max-w-[38rem] sm:mt-14 lg:ml-[50%]">
          <p className="cuenta text-[1.15rem] leading-[1.25] tracking-[-0.01em] sm:text-[1.6rem]" style={{ animationDelay: '320ms' }}>{detalle}</p>
          <p className="cuenta mt-4 text-sm text-terc" style={{ animationDelay: '400ms' }}>{fechaLarga(hoy)}</p>
        </div>
      </section>

      {todas.length === 0 ? (
        <div className="flex items-center gap-3 border-t border-regla-fria/60 py-8 text-pag-tx lg:ml-[14%]">
          <CheckCircle2 size={28} aria-hidden="true" />
          <p>No hay nada pendiente.</p>
        </div>
      ) : (
        <div className="lg:ml-[14%]">
          {GRUPOS.filter((g) => grupos[g.id].length > 0).map((g) => (
            <section key={g.id} aria-label={g.titulo} className="mb-16 last:mb-8">
              <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h2 className="text-[1.15rem] uppercase tracking-[0.08em] sm:text-[1.5rem]">{g.titulo}</h2>
                <span className="text-sm text-terc">
                  {grupos[g.id].length} {grupos[g.id].length === 1 ? 'deuda' : 'deudas'} · {formatoSoles(suma(grupos[g.id]))}
                </span>
              </div>
              <div className="border-t border-regla-fria/60">
                {grupos[g.id].map((r) => (
                  <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={primeraVez ? Math.min(indice++, 8) : undefined} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Cierre: una invitación dentro de la frase, no un botón */}
      <p className="mt-6 max-w-[34rem] text-[1.3rem] leading-[1.2] tracking-[-0.01em] sm:text-[1.9rem] lg:ml-[50%]">
        ¿Cómo viene el resto del año?{' '}
        <Link to="/panorama" className="border-b border-tinta hover:text-suave">mira los próximos 12 meses</Link>
      </p>
    </div>
  )
}
