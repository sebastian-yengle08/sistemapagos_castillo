import { useState } from 'react'
import { NavLink, Outlet, Link } from 'react-router-dom'
import { Building2, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

const compartidos = [
  ['/', 'Deudas'],
  ['/calendario', 'Calendario'],
  ['/avisos', 'Avisos'],
  ['/prestamos', 'Préstamos'],
]
const menus = {
  asistente: [
    ...compartidos,
    ['/proveedores', 'Proveedores'],
    ['/configuracion', 'Configuración'],
  ],
  gerente: [
    ...compartidos,
    ['/estadisticas', 'Estadísticas'],
    ['/reportes', 'Reportes'],
    ['/metodos', 'Métodos de pago'],
    ['/configuracion', 'Configuración'],
    ['/historial', 'Historial'],
  ],
}

export default function Layout() {
  const { perfil, bloquear } = useAuth()
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="min-h-screen">
      <header className="bg-marino text-white shadow-sm">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-8">
          <Link
            to="/"
            className="flex items-center gap-2 text-xl font-extrabold"
          >
            <Building2 size={23} /> Pagos Castillo
          </Link>
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            Demostración local
          </span>
          <div className="flex items-center gap-3">
            <span className="text-sm">
              {perfil === 'gerente' ? 'Gerente' : 'Asistente'}
            </span>
            <button
              onClick={bloquear}
              className="flex min-h-11 items-center gap-1 text-sm font-semibold"
            >
              <LogOut size={18} /> Salir
            </button>
            <button
              className="min-h-11 lg:hidden"
              onClick={() => setAbierto(!abierto)}
              aria-label={abierto ? 'Cerrar menú' : 'Abrir menú'}
              aria-expanded={abierto}
            >
              {abierto ? <X /> : <Menu />}
            </button>
          </div>
        </div>
        <nav
          aria-label="Menú principal"
          className={`mx-auto max-w-[1280px] flex-wrap gap-1 px-4 pb-3 lg:flex lg:px-8 ${abierto ? 'flex' : 'hidden'}`}
        >
          {menus[perfil].map(([ruta, etiqueta]) => (
            <NavLink
              key={ruta}
              to={ruta}
              end={ruta === '/'}
              onClick={() => setAbierto(false)}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10'}`
              }
            >
              {etiqueta}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1280px] px-4 py-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  )
}
