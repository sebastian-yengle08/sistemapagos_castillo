/** Anillo de progreso (p. ej. cuotas pagadas de un préstamo). Se dibuja animado salvo con movimiento reducido. */
export default function AnilloProgreso({ porcentaje, tamano = 64, grosor = 7, etiqueta }) {
  const radio = (tamano - grosor) / 2
  const circunferencia = 2 * Math.PI * radio
  const destino = circunferencia * (1 - Math.min(100, Math.max(0, porcentaje)) / 100)
  return (
    <span className="loan-ring" style={{ width: tamano, height: tamano }} role="img" aria-label={etiqueta}>
      <svg width={tamano} height={tamano} viewBox={`0 0 ${tamano} ${tamano}`} aria-hidden="true">
        <circle cx={tamano / 2} cy={tamano / 2} r={radio} strokeWidth={grosor} className="loan-ring-track" />
        <circle
          cx={tamano / 2}
          cy={tamano / 2}
          r={radio}
          strokeWidth={grosor}
          className="loan-ring-value"
          strokeDasharray={circunferencia}
          strokeDashoffset={destino}
          style={{ '--ring-from': `${circunferencia}px`, '--ring-to': `${destino}px` }}
        />
      </svg>
      <b>{porcentaje}%</b>
    </span>
  )
}
