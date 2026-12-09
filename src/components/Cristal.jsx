// Adornos de la identidad: un racimo de cubos de vidrio (SVG) y un halo difuso. Son solo decoración.
import { useId } from 'react'

const S = 54
const X = [0.866 * S, 0.5 * S]
const Y = [-0.866 * S, 0.5 * S]
const Z = [0, -S]
const pos = (i, j, k) => [i * X[0] + j * Y[0] + k * Z[0], i * X[1] + j * Y[1] + k * Z[1]]
const pts = (...p) => p.map((q) => q.join(',')).join(' ')

// Cubos del racimo (i, j, k): escalonado, como una pequeña escalera de vidrio
const CUBOS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [2, 0, 0], [1, 0, 1], [0, 1, 1], [2, 0, 1]]
  .sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))

function vertices(cx, cy) {
  return {
    t: [cx, cy - S],
    ur: [cx + 0.866 * S, cy - 0.5 * S],
    lr: [cx + 0.866 * S, cy + 0.5 * S],
    b: [cx, cy + S],
    ll: [cx - 0.866 * S, cy + 0.5 * S],
    ul: [cx - 0.866 * S, cy - 0.5 * S],
    c: [cx, cy],
  }
}

/** Racimo de cubos de vidrio con bordes de luz blanca y finas franjas de espectro. */
export function Cristal({ className = '' }) {
  const id = useId().replace(/:/g, '')
  return (
    <svg viewBox="-230 -300 460 520" className={`cristal pointer-events-none ${className}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}e`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ff4d4d" />
          <stop offset="0.35" stopColor="#ffd24d" />
          <stop offset="0.65" stopColor="#4de0ff" />
          <stop offset="1" stopColor="#4d6bff" />
        </linearGradient>
        <filter id={`${id}b`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
      </defs>
      {CUBOS.map(([i, j, k], n) => {
        const [cx, cy] = pos(i, j, k)
        const v = vertices(cx, cy)
        return (
          <g key={n}>
            <polyline points={pts(v.ul, v.t, v.ur)} fill="none" stroke="#5b7bff" strokeWidth="5" opacity="0.65" filter={`url(#${id}b)`} />
            <polygon points={pts(v.ul, v.c, v.ll, v.b)} fill="rgba(255,253,249,0.025)" stroke="rgba(255,253,249,0.3)" strokeWidth="1" strokeLinejoin="round" />
            <polygon points={pts(v.c, v.ur, v.lr, v.b)} fill="rgba(255,253,249,0.06)" stroke="rgba(255,253,249,0.3)" strokeWidth="1" strokeLinejoin="round" />
            <polygon points={pts(v.t, v.ur, v.c, v.ul)} fill="rgba(255,253,249,0.11)" stroke="#fffdf9" strokeWidth="1.8" strokeLinejoin="round" />
            {n % 2 === 0 && <line x1={v.b[0]} y1={v.b[1]} x2={v.lr[0]} y2={v.lr[1]} stroke={`url(#${id}e)`} strokeWidth="3" strokeLinecap="round" />}
            {n % 3 === 1 && <line x1={v.ul[0]} y1={v.ul[1]} x2={v.t[0]} y2={v.t[1]} stroke={`url(#${id}e)`} strokeWidth="2.5" strokeLinecap="round" />}
          </g>
        )
      })}
    </svg>
  )
}

/** Anillo de luz fría, muy desenfocado: el centro queda casi negro y los bordes se recortan en la pantalla. */
export function Halo({ className = '', fuerza = 1 }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute rounded-full ${className}`}
      style={{
        border: '80px solid transparent',
        borderColor: 'rgba(70,110,255,.55) rgba(150,90,255,.42) rgba(60,200,255,.38) rgba(70,110,255,.22)',
        filter: 'blur(72px)',
        opacity: fuerza,
      }}
    />
  )
}

/** Atmósfera fija detrás de toda la aplicación (sobria: la lectura manda). */
export function Atmosfera({ fuerza = 0.4 }) {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <Halo className="-left-[35%] -top-[55%] h-[1000px] w-[1200px]" fuerza={fuerza} />
      <Halo className="-bottom-[60%] -right-[35%] h-[1000px] w-[1200px]" fuerza={fuerza * 0.8} />
    </div>
  )
}
