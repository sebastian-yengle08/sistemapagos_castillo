// HU-12: historial de acciones (gerente). Solo lectura: sin filtros, buscador ni botones.
import { useEffect, useMemo, useState } from 'react'
import { FilePlus2, Pencil, Trash2, Wallet, Landmark, History } from 'lucide-react'
import { cliente } from '../auth/cliente'
import { Tarjeta, Vacio } from '../components/ui'
import { fechaLarga, fechaLimaDeInstante, horaLima, hoyISO, nombreDia, sumarDias } from '../utils/fechas'

const ICONOS = {
  crear: [FilePlus2, 'bg-brand/10 text-brand'],
  editar: [Pencil, 'bg-pend-bg text-pend-tx'],
  eliminar: [Trash2, 'bg-venc-bg text-venc-tx'],
  pago: [Wallet, 'bg-pag-bg text-pag-tx'],
  prestamo: [Landmark, 'bg-brand/10 text-brand'],
  'corregir-pago': [Pencil, 'bg-pend-bg text-pend-tx'],
  otro: [History, 'bg-slate-900/[.05] text-suave'],
}

function tituloDia(fecha, hoy) {
  if (fecha === hoy) return 'Hoy'
  if (fecha === sumarDias(hoy, -1)) return 'Ayer'
  return `${nombreDia(fecha).replace(/^./, (c) => c.toUpperCase())}, ${fechaLarga(fecha)}`
}

export default function HistorialPage() {
  const [historial, setHistorial] = useState(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    let activo = true
    async function cargar() {
      const { data, error: fallo } = await cliente.from('historial').select('id,perfil,accion,texto,ts').order('ts', { ascending: false }).limit(200)
      if (!activo) return
      if (fallo) setError(true)
      else setHistorial(data)
    }
    cargar().catch(() => { if (activo) setError(true) })
    return () => { activo = false }
  }, [])
  const hoy = hoyISO()
  const [perfil, setPerfil] = useState('Todos')

  // Agrupa por día (hora de Lima), de lo más reciente a lo más antiguo
  const grupos = useMemo(() => {
    const orden = (historial ?? []).filter((e) => perfil === 'Todos' || e.perfil === perfil).sort((a, b) => (a.ts < b.ts ? 1 : -1))
    const mapa = new Map()
    for (const e of orden) {
      const f = fechaLimaDeInstante(e.ts)
      if (!mapa.has(f)) mapa.set(f, [])
      mapa.get(f).push(e)
    }
    return [...mapa.entries()]
  }, [historial, perfil])

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold sm:text-3xl">Historial</h1>
      <p className="mt-1 text-suave">Hasta 200 movimientos recientes, de lo más reciente a lo más antiguo.</p>
      <div className="queue-filters" aria-label="Filtrar por perfil">
        {['Todos', 'Gerente', 'Asistente'].map(valor => <button key={valor} type="button" aria-pressed={perfil === valor} onClick={() => setPerfil(valor)}>{valor}</button>)}
      </div>

      {error ? <p role="alert" className="mt-6">No se pudo cargar el historial. Vuelve a abrir la página para intentar de nuevo.</p> : historial === null ? <p role="status" className="mt-6">Cargando historial…</p> : grupos.length === 0 ? (
        <div className="mt-6">
          <Vacio icono={History} titulo="Aún no hay movimientos" texto="Cuando se use el sistema, las acciones aparecerán aquí." />
        </div>
      ) : (
        <div className="mt-6 flex flex-col gap-6">
          {grupos.map(([fecha, lista]) => (
            <section key={fecha} aria-label={tituloDia(fecha, hoy)}>
              <h2 className="mb-2 text-lg font-bold">{tituloDia(fecha, hoy)}</h2>
              <Tarjeta className="divide-y divide-borde">
                {lista.map((e) => {
                  const [Icono, clase] = ICONOS[e.accion] ?? ICONOS.otro
                  return (
                    <div key={e.id} className="flex items-center gap-3 p-3 sm:p-4">
                      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${clase}`}>
                        <Icono size={20} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{e.texto}</p>
                        <p className="text-sm text-suave">{horaLima(e.ts)}</p>
                      </div>
                      <span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${e.perfil === 'Gerente' ? 'bg-brand text-white' : 'bg-slate-900/[.05] text-tinta'}`}>{e.perfil}</span>
                    </div>
                  )
                })}
              </Tarjeta>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
