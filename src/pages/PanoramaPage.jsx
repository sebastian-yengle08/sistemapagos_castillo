// Panorama: reemplaza al calendario. Doce columnas, una por mes, con lo que hay por pagar en cada una.
// Al elegir un mes se abre su detalle debajo. Las deudas de meses anteriores van juntas en "Atrasadas".
import { useMemo, useState } from 'react'
import { useDatos } from '../data/useDatos'
import ReciboFila from '../components/ReciboFila'
import { Cristal } from '../components/Cristal'
import { formatoSoles } from '../utils/dinero'
import { hoyISO, nombreMes, partes, fechaLarga } from '../utils/fechas'

const MES_CORTO = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC']
const suma = (l) => l.reduce((t, r) => t + (Number(r.monto) || 0), 0)
const clave = (a, m) => a * 12 + (m - 1)

export default function PanoramaPage() {
  const { recibos } = useDatos()
  const hoy = hoyISO()
  const { a: aH, m: mH } = partes(hoy)
  const [elegida, setElegida] = useState(null)

  const columnas = useMemo(() => {
    const base = clave(aH, mH)
    const meses = Array.from({ length: 12 }, (_, i) => {
      const c = base + i
      return { a: Math.floor(c / 12), m: (c % 12) + 1, recibos: [] }
    })
    const atrasadas = []
    const despues = []
    for (const r of recibos) {
      if (r.estado === 'Pagado') continue // lo pagado no se cuenta: ya no es deuda
      const { a, m } = partes(r.fechaLimite)
      const c = clave(a, m)
      if (c < base) atrasadas.push(r)
      else if (c >= base + 12) despues.push(r)
      else meses[c - base].recibos.push(r)
    }
    const lista = []
    if (atrasadas.length) lista.push({ id: 'atrasadas', etiqueta: 'ATR', titulo: 'Atrasadas', recibos: atrasadas, atraso: true })
    meses.forEach((x) => lista.push({ id: `${x.a}-${x.m}`, etiqueta: MES_CORTO[x.m - 1], titulo: `${nombreMes(x.m)} ${x.a}`, recibos: x.recibos }))
    if (despues.length) lista.push({ id: 'despues', etiqueta: '+', titulo: 'Más adelante', recibos: despues })
    lista.forEach((c) => {
      c.recibos.sort((x, y) => (x.fechaLimite < y.fechaLimite ? -1 : 1))
      c.total = suma(c.recibos)
    })
    return lista
  }, [recibos, aH, mH])

  const maximo = Math.max(1, ...columnas.map((c) => c.total))
  const totalGeneral = columnas.reduce((t, c) => t + c.total, 0)
  const sel = columnas.find((c) => c.id === elegida) ?? columnas.find((c) => c.recibos.length > 0) ?? columnas.find((c) => !c.atraso)

  return (
    <div>
      <section aria-label="Resumen" className="relative pb-12 pt-10 sm:pb-16 sm:pt-16">
        <Cristal className="absolute -right-10 top-4 w-[11rem] opacity-70 sm:right-[4%] sm:w-[16rem]" />
        <div className="relative lg:pl-[14%]">
          <h1 className="text-[clamp(2.9rem,9.4vw,8.5rem)] tracking-[-0.02em]">
            <span className="linea" style={{ '--l': 0 }}><span>Los próximos</span></span>
            <span className="linea" style={{ '--l': 1 }}><span>12 meses</span></span>
          </h1>
        </div>
        <p className="cuenta relative mt-8 max-w-[34rem] text-[1.15rem] leading-[1.25] tracking-[-0.01em] sm:text-[1.6rem] lg:ml-[50%]" style={{ animationDelay: '300ms' }}>
          {totalGeneral > 0 ? `${formatoSoles(totalGeneral)} por pagar. Elige un mes para ver qué vence y cuándo.` : 'No hay deudas por pagar en los próximos meses.'}
          <span className="mt-3 block text-sm text-terc">{fechaLarga(hoy)}</span>
        </p>
      </section>

      {/* Columnas: la altura es lo que hay por pagar ese mes */}
      <div role="group" aria-label="Deuda por mes" className="flex h-56 items-stretch gap-1 border-b border-regla-fria/60 sm:h-80 sm:gap-2 lg:ml-[14%]">
        {columnas.map((c) => {
          const activa = sel?.id === c.id
          const alto = c.total > 0 ? Math.max(4, (c.total / maximo) * 100) : 0
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setElegida(c.id)}
              aria-pressed={activa}
              aria-label={`${c.titulo}: ${c.recibos.length} ${c.recibos.length === 1 ? 'deuda' : 'deudas'}, ${formatoSoles(c.total)}`}
              className="press group flex min-w-0 flex-1 flex-col justify-end"
            >
              <span
                className={`block w-full origin-bottom transition-[background-color] duration-200 ${
                  c.total === 0 ? 'h-px bg-tinta/20' : activa ? (c.atraso ? 'bg-venc-tx' : 'bg-tinta') : c.atraso ? 'bg-venc-tx/50 group-hover:bg-venc-tx/80' : 'bg-tinta/25 group-hover:bg-tinta/55'
                }`}
                style={c.total > 0 ? { height: `${alto}%` } : undefined}
              />
            </button>
          )
        })}
      </div>
      <div className="flex gap-1 pt-3 sm:gap-2 lg:ml-[14%]" aria-hidden="true">
        {columnas.map((c) => (
          <span key={c.id} className={`min-w-0 flex-1 text-center text-[0.7rem] tracking-[0.04em] sm:text-xs ${sel?.id === c.id ? 'text-tinta' : 'text-terc'}`}>{c.etiqueta}</span>
        ))}
      </div>

      {/* Detalle del mes elegido */}
      {sel && (
        <section key={sel.id} aria-label={`Detalle de ${sel.titulo}`} className="mt-16 sm:mt-24 lg:ml-[14%]">
          <h2 className="cuenta text-[clamp(2.4rem,7vw,6rem)] leading-[1.01] tracking-[-0.02em]">{sel.titulo}</h2>
          <p className="cuenta mt-4 text-[1.15rem] leading-[1.25] text-suave sm:text-[1.5rem]" style={{ animationDelay: '80ms' }}>
            {sel.recibos.length === 0
              ? 'Sin deudas este mes.'
              : `${sel.recibos.length} ${sel.recibos.length === 1 ? 'deuda' : 'deudas'} · ${formatoSoles(sel.total)}`}
          </p>
          {sel.recibos.length > 0 && (
            <div className="mt-8 border-t border-regla-fria/60">
              {sel.recibos.map((r, i) => (
                <ReciboFila key={r.id} recibo={r} hoy={hoy} indice={Math.min(i, 8)} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
