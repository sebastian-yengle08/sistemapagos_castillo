// Pequeñas ayudas de movimiento compartidas por las pantallas.
import { useEffect, useState } from 'react'

/**
 * true solo un instante después de que la pantalla aparece. Sirve para que las entradas escalonadas de las
 * listas ocurran la primera vez que se ve la pantalla, pero no cada vez que se cambia un filtro o un mes
 * (lo que se repite muchas veces al día no debe animarse).
 */
export function usePrimeraVez(ms = 700) {
  const [primera, setPrimera] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setPrimera(false), ms)
    return () => clearTimeout(t)
  }, [ms])
  return primera
}

/**
 * Mantiene montado un componente unos milisegundos después de que deja de ser visible, para que su
 * animación de salida alcance a verse (si el padre lo desmonta de golpe, la salida nunca se ve).
 */
export function useMontadoConSalida(visible, ms = 180) {
  const [montado, setMontado] = useState(visible)
  useEffect(() => {
    if (visible) {
      setMontado(true)
      return undefined
    }
    const t = setTimeout(() => setMontado(false), ms)
    return () => clearTimeout(t)
  }, [visible, ms])
  return visible || montado
}
