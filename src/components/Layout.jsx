// Marco de la aplicación.
// Escritorio: barra superior de papel con el menú centrado, "Nuevo recibo" (asistente) y "Cerrar sesión".
// Celular: cabecera con la marca y barra de navegación inferior.
import { useSyncExternalStore } from 'react'
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { Bell, CalendarDays, FilePlus2, Landmark, History, LogOut, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useDatos } from '../data/useDatos'
import { agruparAvisos } from '../utils/avisos'
import { hoyISO } from '../utils/fechas'

const MENU = {
  asistente: [
    { a: '/', t: 'Calendario', I: CalendarDays, fin: true },
    { a: '/avisos', t: 'Avisos', I: Bell },
    { a: '/prestamos', t: 'Préstamos', I: Landmark },
    { a: '/recibos/nuevo', t: 'Nuevo recibo', I: FilePlus2 },
  ],
  gerente: [
    { a: '/', t: 'Calendario', I: CalendarDays, fin: true },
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

/** Marca: una torre almenada y el nombre. */
function Marca() {
  return (
    <Link to="/" className="press flex items-center gap-2.5 rounded-lg" aria-label="Pagos Castillo, ir al calendario">
      <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-brand text-white">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 21V9h2.5v2h2V9h2v2h2V9H16v2h0V9h3v12H5Z" fill="currentColor" opacity=".95" />
          <path d="M5 9V5.5h2.5V7h2V5.5h2V7h2V5.5H16V7h0V5.5h3V9" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M10.5 21v-4.5a1.5 1.5 0 0 1 3 0V21" fill="#15181d" />
        </svg>
      </span>
      <span className="whitespace-nowrap text-[1.15rem] leading-none tracking-tight text-tinta">
        <span className="font-semibold">Pagos </span>
        <span className="font-display text-[1.3rem] font-semibold">Castillo</span>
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
  const etiquetaRol = <span className="rounded-md border border-borde-fuerte bg-sup px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-[0.08em] text-suave">{nombre}</span>

  return (
    <div className="min-h-screen">
      {esEscritorio ? (
        /* ── Escritorio: barra superior con el menú centrado ── */
        <header className="sticky top-0 z-30 border-b border-borde bg-fondo">
          <div className="mx-auto grid h-16 max-w-[1280px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-8">
            <div className="justify-self-start">
              <Marca />
            </div>
            {/* Todos los botones del menú (incluido "Nuevo recibo" del asistente) quedan juntos y centrados */}
            <nav aria-label="Menú principal" className="flex items-center gap-1">
              {menu.map(({ a, t, fin }) =>
                t === 'Nuevo recibo' ? (
                  <NavLink
                    key={a}
                    to={a}
                    className="press ml-3 inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand px-4 text-[0.95rem] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.14),0_1px_2px_rgba(11,13,16,.3)] hover:bg-brand-dark"
                  >
                    <Plus size={18} aria-hidden="true" /> {t}
                  </NavLink>
                ) : (
                  <NavLink
                    key={a}
                    to={a}
                    end={fin}
                    className={({ isActive }) =>
                      `press relative rounded-lg px-3.5 py-2 text-[0.95rem] font-semibold after:absolute after:inset-x-3.5 after:-bottom-[13px] after:h-0.5 after:origin-left after:rounded-full after:bg-brand after:transition-transform after:duration-200 after:ease-salida ${
                        isActive ? 'text-tinta after:scale-x-100' : 'text-suave after:scale-x-0 hover:text-tinta'
                      }`
                    }
                  >
                    {t}
                  </NavLink>
                ),
              )}
            </nav>
            <div className="flex items-center justify-self-end gap-2">
              {etiquetaRol}
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-[0.95rem] font-semibold text-suave hover:bg-tinta/5 hover:text-tinta">
                <LogOut size={18} aria-hidden="true" /> Cerrar sesión
              </button>
            </div>
          </div>
        </header>
      ) : (
        /* ── Celular: cabecera con la marca ── */
        <header className="sticky top-0 z-30 border-b border-borde bg-fondo px-4">
          <div className="flex h-14 items-center justify-between">
            <Marca />
            <div className="flex items-center gap-1.5">
              {etiquetaRol}
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-suave hover:bg-tinta/5">
                <LogOut size={18} aria-hidden="true" /> Salir
              </button>
            </div>
          </div>
        </header>
      )}

      <main key={pathname} className="mx-auto max-w-[1280px] px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-8">
        <Outlet />
      </main>

      {/* Celular: navegación inferior. "Nuevo recibo" es el botón central destacado (asistente) */}
      {!esEscritorio && !esFormulario && (
        <nav aria-label="Menú principal" className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around border-t border-borde bg-sup px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-[0_-6px_20px_-8px_rgba(11,13,16,.12)]">
          {menu.map(({ a, t, I, fin }) =>
            t === 'Nuevo recibo' ? (
              <NavLink key={a} to={a} className="press -mt-5 flex min-h-16 flex-1 flex-col items-center justify-end gap-0.5 text-xs font-semibold text-tinta">
                <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand text-white shadow-[0_6px_16px_-4px_rgba(11,13,16,.55)] ring-4 ring-sup">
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
                  `press relative flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold before:absolute before:top-0 before:h-0.5 before:w-8 before:origin-center before:rounded-full before:bg-brand before:transition-transform before:duration-200 before:ease-salida ${
                    isActive ? 'text-brand before:scale-x-100' : 'text-suave before:scale-x-0'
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
