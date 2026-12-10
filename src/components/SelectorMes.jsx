import { useEffect, useId, useRef, useState } from 'react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Ventana } from './ui'
import { nombreMes } from '../utils/fechas'

// Los límites son meses ISO inclusivos; permite reutilizarse en periodos cerrados.
export default function SelectorMes({ valor, onCambio, minimo, maximo }) {
  const [abierto, setAbierto] = useState(false)
  const [anio, setAnio] = useState(Number(valor.slice(0, 4)))
  const [movil, setMovil] = useState(() => window.matchMedia('(max-width: 639px)').matches)
  const ancla = useRef(null)
  const boton = useRef(null)
  const id = useId()
  useEffect(() => {
    const media = window.matchMedia('(max-width: 639px)')
    const cambiar = () => setMovil(media.matches)
    media.addEventListener('change', cambiar)
    return () => media.removeEventListener('change', cambiar)
  }, [])
  useEffect(() => {
    if (!abierto || movil) return undefined
    const fuera = (e) => { if (!ancla.current?.contains(e.target)) setAbierto(false) }
    const tecla = (e) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus() } }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('pointerdown', fuera); document.removeEventListener('keydown', tecla) }
  }, [abierto, movil])
  const contenido = <>
    <div className="period-year">
      <button type="button" aria-label="Año anterior" disabled={anio <= Number(minimo.slice(0, 4))} onClick={() => setAnio(anio - 1)}><ChevronLeft size={20} /></button>
      <strong>{anio}</strong>
      <button type="button" aria-label="Año siguiente" disabled={anio >= Number(maximo.slice(0, 4))} onClick={() => setAnio(anio + 1)}><ChevronRight size={20} /></button>
    </div>
    <div className="period-months">{Array.from({ length: 12 }, (_, i) => {
      const mes = `${anio}-${String(i + 1).padStart(2, '0')}`
      return <button type="button" key={mes} disabled={mes < minimo || mes > maximo} aria-pressed={mes === valor} onClick={() => { onCambio(mes); setAbierto(false); if (!movil) boton.current?.focus() }}>{nombreMes(i + 1).slice(0, 3)}</button>
    })}</div>
  </>
  return <div className="period-anchor" ref={ancla}>
    <button ref={boton} type="button" className="month-picker-trigger" aria-haspopup="dialog" aria-expanded={abierto} aria-controls={abierto ? id : undefined} onClick={() => { setAnio(Number(valor.slice(0, 4))); setAbierto(!abierto) }}><CalendarDays size={17} aria-hidden="true" /><span>{nombreMes(Number(valor.slice(5, 7)))} {valor.slice(0, 4)}</span><ChevronDown size={16} aria-hidden="true" /></button>
    {abierto && !movil && <div id={id} role="dialog" aria-label="Seleccionar mes y año" className="period-picker">{contenido}</div>}
    {movil && <Ventana abierta={abierto} onCerrar={() => setAbierto(false)} titulo="Seleccionar mes y año"><div id={id}><h2 className="font-bold">Seleccionar mes y año</h2>{contenido}</div></Ventana>}
  </div>
}
