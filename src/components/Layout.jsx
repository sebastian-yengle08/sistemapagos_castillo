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

/** Marca: un círculo de brasa y el nombre en minúsculas, como una esfera de reloj encendida. */
function Marca() {
  return (
    <Link to="/" className="press flex items-center gap-2.5 rounded-full pr-2" aria-label="Pagos Castillo, ir a Plazos">
      <span className="h-6 w-6 rounded-full bg-obra" aria-hidden="true" />
      <span className="text-[1.15rem] font-bold leading-none tracking-tight text-white">pagos castillo</span>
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
  const etiquetaRol = <span className="rounded-full border border-borde-fuerte px-2.5 py-0.5 text-xs text-suave">{nombre}</span>

  return (
    <div className="min-h-screen">
      {esEscritorio ? (
        /* ── Escritorio: barra transparente, enlaces en píldora y un solo botón con brillo ── */
        <header className="relative z-30">
          <div className="mx-auto grid h-20 max-w-[1200px] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 px-8">
            <div className="justify-self-start">
              <Marca />
            </div>
            <nav aria-label="Menú principal" className="flex items-center gap-1">
              {menu.filter((m) => m.t !== 'Nuevo recibo').map(({ a, t, fin }) => (
                <NavLink
                  key={a}
                  to={a}
                  end={fin}
                  className={({ isActive }) =>
                    `press inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-[0.95rem] transition-colors duration-150 ${isActive ? 'bg-white/10 font-medium text-white' : 'text-suave hover:text-white'}`
                  }
                >
                  {t}
                  {t === 'Avisos' && avisos > 0 && <span className="min-w-5 rounded-full bg-venc-bg px-1.5 text-center text-xs font-bold leading-5 text-venc-tx">{avisos}</span>}
                </NavLink>
              ))}
            </nav>
            <div className="flex items-center justify-self-end gap-3">
              {perfil === 'asistente' && (
                <NavLink to="/recibos/nuevo" className="press brillo inline-flex min-h-11 items-center gap-1.5 rounded-[4px] bg-obra px-4 text-[0.95rem] font-medium text-sobre-brasa">
                  <Plus size={18} aria-hidden="true" /> Nuevo recibo
                </NavLink>
              )}
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[0.95rem] text-suave hover:text-white" aria-label={`Cerrar sesión (${nombre})`}>
                <LogOut size={18} aria-hidden="true" /> {nombre}
              </button>
            </div>
          </div>
        </header>
      ) : (
        /* ── Celular: cabecera con la marca ── */
        <header className="sticky top-0 z-30 border-b border-borde bg-fondo px-4 text-white">
          <div className="flex h-14 items-center justify-between">
            <Marca />
            <div className="flex items-center gap-1.5">
              {etiquetaRol}
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold text-white/75 hover:bg-white/10">
                <LogOut size={18} aria-hidden="true" /> Salir
              </button>
            </div>
          </div>
        </header>
      )}

      <main key={pathname} className="mx-auto max-w-[1200px] px-4 pb-28 pt-5 lg:px-8 lg:pb-20 lg:pt-6">
        <Outlet />
      </main>

      {/* Celular: navegación inferior. "Nuevo recibo" es el botón central destacado (asistente) */}
      {!esEscritorio && !esFormulario && (
        <nav aria-label="Menú principal" className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around border-t border-borde bg-fondo px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          {menu.map(({ a, t, I, fin }) =>
            t === 'Nuevo recibo' ? (
              <NavLink key={a} to={a} className="press -mt-5 flex min-h-16 flex-1 flex-col items-center justify-end gap-0.5 text-xs font-semibold text-white">
                <span className="grid h-14 w-14 place-items-center rounded-[4px] bg-obra text-sobre-brasa brillo">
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
