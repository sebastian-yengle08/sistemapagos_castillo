// Marco de la aplicación.
// Escritorio: una barra superior mínima (marca a la izquierda; enlaces en mayúsculas pequeñas y "Nuevo recibo" con contorno a la derecha).
// Celular: cabecera con la marca y barra inferior con tres destinos y el botón central de "Nuevo recibo".
import { useSyncExternalStore } from 'react'
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { Timer, CalendarDays, FilePlus2, Landmark, History, LogOut, Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Atmosfera } from './Cristal'
import AvisosPush from './AvisosPush'

const MENU = {
  asistente: [
    { a: '/', t: 'Inicio', I: Timer, fin: true },
    { a: '/panorama', t: 'Panorama', I: CalendarDays },
    { a: '/prestamos', t: 'Préstamos', I: Landmark },
    { a: '/recibos/nuevo', t: 'Nuevo recibo', I: FilePlus2 },
  ],
  gerente: [
    { a: '/', t: 'Inicio', I: Timer, fin: true },
    { a: '/panorama', t: 'Panorama', I: CalendarDays },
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

/** Marca: solo el nombre, en minúsculas. */
function Marca() {
  return (
    <Link to="/" className="press rounded-sm text-[1.25rem] leading-none tracking-[-0.01em] text-tinta" aria-label="Pagos Castillo, ir al inicio">
      pagos castillo
    </Link>
  )
}

export default function Layout() {
  const { perfil, bloquear } = useAuth()
  const { pathname } = useLocation()
  const menu = MENU[perfil]
  const esEscritorio = useEsEscritorio()
  // En los formularios se oculta la barra inferior: el teclado del celular y la barra
  // fija tapaban los campos (por ejemplo, "Monto de cada cuota") y no dejaban escribir.
  const esFormulario = /^\/(recibos|prestamos)\/(nuevo|[^/]+\/editar)\/?$/.test(pathname)
  const nombre = perfil === 'asistente' ? 'Asistente' : 'Gerente'

  return (
    <div className="relative min-h-screen">
      <Atmosfera fuerza={0.4} />

      {esEscritorio ? (
        <header className="sticky top-0 z-30 bg-fondo">
          <div className="mx-auto flex h-24 max-w-[1320px] items-center justify-between gap-6 px-[5vw]">
            <Marca />
            <nav aria-label="Menú principal" className="flex items-center gap-8">
              {menu.filter((m) => m.t !== 'Nuevo recibo').map(({ a, t, fin }) => (
                <NavLink
                  key={a}
                  to={a}
                  end={fin}
                  className={({ isActive }) =>
                    `press inline-flex min-h-11 items-center border-b text-[0.8rem] uppercase tracking-[0.12em] ${isActive ? 'border-tinta text-tinta' : 'border-transparent text-suave hover:text-tinta'}`
                  }
                >
                  {t}
                </NavLink>
              ))}
              {perfil === 'asistente' && (
                <NavLink to="/recibos/nuevo" className="press inline-flex min-h-11 items-center gap-2 border border-tinta px-4 text-[0.8rem] uppercase tracking-[0.12em] text-tinta hover:bg-tinta hover:text-sobre-brasa">
                  <Plus size={16} aria-hidden="true" /> Nuevo recibo
                </NavLink>
              )}
              <AvisosPush />
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-2 text-[0.8rem] uppercase tracking-[0.12em] text-suave hover:text-tinta" aria-label={`Cerrar sesión (${nombre})`}>
                <LogOut size={16} aria-hidden="true" /> {nombre}
              </button>
            </nav>
          </div>
        </header>
      ) : (
        <header className="sticky top-0 z-30 border-b border-borde bg-fondo/95 px-4">
          <div className="flex h-14 items-center justify-between">
            <Marca />
            <div className="flex items-center">
              <AvisosPush compacto />
              <button type="button" onClick={bloquear} className="press inline-flex min-h-11 items-center gap-1.5 px-2 text-sm text-suave hover:text-tinta" aria-label={`Cerrar sesión (${nombre})`}>
                <LogOut size={18} aria-hidden="true" /> Salir
              </button>
            </div>
          </div>
        </header>
      )}

      <main key={pathname} className="relative z-10 mx-auto max-w-[1320px] px-[5vw] pb-32 pt-2 lg:pb-24">
        <Outlet />
      </main>

      {/* Celular: tres destinos y, para el asistente, "Nuevo recibo" al centro */}
      {!esEscritorio && !esFormulario && (
        <nav aria-label="Menú principal" className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around border-t border-borde bg-fondo/95 px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))]">
          {menu.map(({ a, t, I, fin }) =>
            t === 'Nuevo recibo' ? (
              <NavLink key={a} to={a} className="press -mt-5 flex min-h-16 flex-1 flex-col items-center justify-end gap-1 text-xs text-tinta">
                <span className="grid h-14 w-14 place-items-center bg-tinta text-sobre-brasa">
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
                  `press relative flex min-h-16 flex-1 flex-col items-center justify-center gap-1 text-xs before:absolute before:top-0 before:h-px before:w-10 before:bg-tinta before:transition-transform before:duration-200 before:ease-salida ${
                    isActive ? 'text-tinta before:scale-x-100' : 'text-terc before:scale-x-0'
                  }`
                }
              >
                <I size={24} aria-hidden="true" />
                {t}
              </NavLink>
            ),
          )}
        </nav>
      )}
    </div>
  )
}
