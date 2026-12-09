// Marco de la aplicación.
// Escritorio: barra superior de papel con el menú centrado, "Nuevo recibo" (asistente) y "Cerrar sesión".
// Celular: cabecera con la marca y barra de navegación inferior.
import { useSyncExternalStore } from 'react'
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { Bell, Timer, CalendarDays, FilePlus2, Landmark, History, LogOut, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDatos } from '../data/useDatos'
import { agruparAvisos } from '../utils/avisos'
import { hoyISO } from '../utils/fechas'

const MENU = {
  asistente: [
    { a: '/', t: 'Plazos', I: Timer, fin: true },
    { a: '/calendario', t: 'Calendario', I: CalendarDays },
    { a: '/avisos', t: 'Avisos', I: Bell },
    { a: '/prestamos', t: 'Préstamos', I: Landmark },
    { a: '/recibos/nuevo', t: 'Nuevo recibo', I: FilePlus2 },
  ],
  gerente: [
    { a: '/', t: 'Plazos', I: Timer, fin: true },
    { a: '/calendario', t: 'Calendario', I: CalendarDays },
    { a: '/avisos', t: 'Avisos', I: Bell },
    { a: '/prestamos', t: 'Préstamos', I: Landmark },
    { a: '/historial', t: 'Historial', I: History },
  ],
}

/** true en pantallas de escritorio (>= 1024 px). Se dibuja UNA sola navegación, no las dos. */
function useEsEscritorio() {
  const consulta = '(min-width: 1024px)'
  return useSyncExternalStore(
    (avisar) => {
      const m = window.matchMedia(consulta)
      m.addEventListener('change', avisar)
      return () => m.removeEventListener('change', avisar)
    },
    () => window.matchMedia(consulta).matches,
  )
}

/** Marca: casco de obra y el nombre en letra industrial. */
function Marca({ oscuro = false }) {
  return (
    <Link to="/" className="press flex items-center gap-2.5 rounded-lg" aria-label="Pagos Castillo, ir a Plazos">
      <span className="grid h-9 w-9 place-items-center rounded-[4px] bg-obra text-brand">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 17a9 9 0 0 1 18 0v1H3v-1Z" fill="currentColor" />
          <path d="M10.5 6.2h3V12h-3z" fill="#f5c400" />
          <path d="M2 19.5h20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      </span>
      <span className={`font-display text-[1.55rem] font-extrabold uppercase leading-[0.85] tracking-wide ${oscuro ? 'text-white' : 'text-tinta'}`}>
        Pagos<br />Castillo
      </span>
    </Link>
  )
}

export default function Layout() {
  const { perfil, bloquear } = useAuth()
  const { recibos } = useDatos()
  const { pathname } = useLocation()
  const avisos = agruparAvisos(recibos, hoyISO()).total
  const menu = MENU[perfil]
  const esEscritorio = useEsEscritorio()
  // En los formularios se oculta la barra inferior: el teclado del celular y la barra
  // fija tapaban los campos (por ejemplo, "Monto de cada cuota") y no dejaban escribir.
  const esFormulario = /^\/(recibos|prestamos)\/(nuevo|[^/]+\/editar)\/?$/.test(pathname)
  const nombre = perfil === 'asistente' ? 'Asistente' : 'Gerente'
  const etiquetaRol = <span className="rounded-[3px] bg-obra px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-brand">{nombre}</span>

  return (
    <div className="min-h-screen">
      {esEscritorio ? (
        /* ── Escritorio: barra lateral oscura, como el cartel de una obra ── */
        <aside className="fixed inset-y-0 left-0 z-30 flex w-[248px] flex-col bg-brand-darker px-5 py-6 text-white">
          <Marca oscuro />
          <div className="peligro mt-6 h-2 w-full" aria-hidden="true" />
          <nav aria-label="Menú principal" className="mt-6 flex flex-col gap-1">
            {menu.map(({ a, t, I, fin }) =>
              t === 'Nuevo recibo' ? (
                <NavLink
                  key={a}
                  to={a}
                  className="press mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-[4px] bg-obra px-4 text-[0.95rem] font-bold text-brand hover:brightness-95"
                >
                  <Plus size={18} aria-hidden="true" /> {t}
                </NavLink>
              ) : (
                <NavLink
                  key={a}
                  to={a}
                  end={fin}
                  className={({ isActive }) =>
                    `press relative flex min-h-11 items-center gap-3 rounded-[4px] px-3 text-[0.95rem] font-semibold before:absolute before:inset-y-1.5 before:left-0 before:w-1 before:origin-center before:rounded-full before:bg-obra before:transition-transform before:duration-200 before:ease-salida ${
                      isActive ? 'bg-white/10 text-white before:scale-y-100' : 'text-white/65 before:scale-y-0 hover:bg-white/5 hover:text-white'
                    }`
                  }
                >
                  <I size={19} aria-hidden="true" />
                  {t}
                  {t === 'Avisos' && avisos > 0 && <span className="ml-auto min-w-6 rounded-[3px] bg-venc-tx px-1.5 text-center text-xs font-bold leading-6 text-white">{avisos}</span>}
                </NavLink>
              ),
            )}
          </nav>
          <div className="mt-auto border-t border-white/15 pt-4">
            <p className="font-display text-xl font-bold uppercase tracking-wide text-obra">{nombre}</p>
            <button type="button" onClick={bloquear} className="press -ml-2 mt-1 inline-flex min-h-11 items-center gap-2 rounded-[4px] px-2 text-[0.95rem] font-semibold text-white/65 hover:bg-white/5 hover:text-white">
              <LogOut size={18} aria-hidden="true" /> Cerrar sesión
            </button>
          </div>
        </aside>
      ) : (
        /* ── Celular: cabecera con la marca ── */
        <header className="sticky top-0 z-30 bg-brand-darker px-4 text-white">
          <div className="flex h-14 items-center justify-between">
            <Marca oscuro />
            <div className="flex items-center gap-1.5">
              {etiquetaRol}
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-white/75 hover:bg-white/10">
                <LogOut size={18} aria-hidden="true" /> Salir
              </button>
            </div>
          </div>
        </header>
      )}

      <main key={pathname} className="mx-auto max-w-[1180px] px-4 pb-28 pt-5 lg:ml-[248px] lg:max-w-none lg:px-12 lg:pb-12 lg:pt-10">
        <Outlet />
      </main>

      {/* Celular: navegación inferior. "Nuevo recibo" es el botón central destacado (asistente) */}
      {!esEscritorio && !esFormulario && (
        <nav aria-label="Menú principal" className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around bg-brand-darker px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          {menu.map(({ a, t, I, fin }) =>
            t === 'Nuevo recibo' ? (
              <NavLink key={a} to={a} className="press -mt-5 flex min-h-16 flex-1 flex-col items-center justify-end gap-0.5 text-xs font-semibold text-white">
                <span className="grid h-14 w-14 place-items-center rounded-[4px] bg-obra text-brand ring-4 ring-brand-darker">
                  <Plus size={28} aria-hidden="true" />
                </span>
                {t}
              </NavLink>
            ) : (
              <NavLink
                key={a}
                to={a}
                end={fin}
                className={({ isActive }) =>
                  `press relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold before:absolute before:top-0 before:h-0.5 before:w-8 before:origin-center before:rounded-full before:bg-obra before:transition-transform before:duration-200 before:ease-salida ${
                    isActive ? 'text-obra before:scale-x-100' : 'text-white/65 before:scale-x-0'
                  }`
                }
              >
                <I size={24} aria-hidden="true" />
                {t}
                {t === 'Avisos' && avisos > 0 && <span className="absolute right-[22%] top-2 min-w-5 rounded-full bg-venc-tx px-1 text-center text-xs font-bold leading-5 text-white">{avisos}</span>}
              </NavLink>
            ),
          )}
        </nav>
      )}
    </div>
  )
}
