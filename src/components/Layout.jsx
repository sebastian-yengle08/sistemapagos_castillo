import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom'
import { Home, Wallet, CalendarDays, Landmark, Users, BarChart3, FileText, CreditCard, Settings, History, LogOut, Menu, X, PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTema } from './useTema'
import ControlTema from './ControlTema'
import CentroNotificaciones from './CentroNotificaciones'
import { MARCA_CONTORNO, MARCA_DETALLE } from './marca'
import { DATOS_CONECTADOS } from '../config/integracion'
import { useDatos } from '../data/useDatos'

// Avisos no tiene acceso propio: se consulta desde la campana del encabezado.
const shared = [
  ['/', 'Inicio', Home],
  ['/deudas', 'Obligaciones', Wallet],
  ['/calendario', 'Calendario', CalendarDays],
  ['/prestamos', 'Préstamos', Landmark],
]
// Accesos fijos de la barra inferior móvil (el resto va en «Más»).
const accesosMoviles = {
  asistente: ['/', '/deudas', '/prestamos'],
  gerente: ['/', '/deudas', '/estadisticas'],
}
const menus = {
  asistente: [...shared, ['/proveedores', 'Proveedores', Users], ['/metodos', 'Medios de pago', CreditCard], ['/configuracion', 'Configuración', Settings]],
  gerente: [...shared, ['/estadisticas', 'Panorama', BarChart3], ['/reportes', 'Reportes', FileText], ['/metodos', 'Medios de pago', CreditCard], ['/proveedores', 'Proveedores', Users], ['/configuracion', 'Configuración', Settings], ['/historial', 'Historial', History]],
}

export function Marca() {
  return (
    <span className="marca">
      <svg viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d={MARCA_CONTORNO} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />
        <path d={MARCA_DETALLE} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <strong>Pagos Castillo</strong>
    </span>
  )
}

export default function Layout() {
  const { perfil, cerrarSesion } = useAuth()
  const { estado: estadoDatos } = useDatos()
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('pc.sidebar') === '1' } catch { return false }
  })
  const [open, setOpen] = useState(false)
  const [closing, setClosing] = useState(false)
  const sheet = useRef(null)
  const trigger = useRef(null)
  const [theme, setTheme] = useTema()
  const location = useLocation()

  useEffect(() => {
    try { localStorage.setItem('pc.sidebar', collapsed ? '1' : '0') } catch { /* preferencia temporal */ }
  }, [collapsed])
  const closeMenu = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOpen(false)
      return
    }
    setClosing(true)
    window.setTimeout(() => { setOpen(false); setClosing(false) }, 250)
  }
  useEffect(() => { setOpen(false); setClosing(false) }, [location.pathname])
  useEffect(() => {
    if (!open) return
    const onKey = event => {
      if (event.key === 'Escape') { closeMenu(); return }
      if (event.key !== 'Tab') return
      const items = [...sheet.current.querySelectorAll('a[href], button:not([disabled])')]
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('keydown', onKey); trigger.current?.focus() }
  }, [open])

  const nav = ([to, label, Icon]) => (
    <NavLink key={to} to={to} end={to === '/'} title={label} className={({ isActive }) => 'nav-item' + (isActive ? ' active' : '')}>
      <Icon size={20} /><span>{label}</span>
    </NavLink>
  )

  return (
    <div className={'app-shell' + (collapsed ? ' collapsed' : '')}>
      <aside className="sidebar">
        <Link to="/" className="sidebar-brand"><Marca /></Link>
        <nav aria-label="Navegación principal">{menus[perfil].map(nav)}</nav>
        <div className="sidebar-bottom">
          <button className="nav-item" onClick={cerrarSesion}><LogOut size={20} /><span>Cerrar sesión</span></button>
          <button className="nav-item collapse-button" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}>
            {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}<span>Contraer menú</span>
          </button>
        </div>
      </aside>
      <div className="app-content">
        <header className="topbar">
          <div className="topbar-identity"><span className="topbar-brand">Pagos Castillo</span>{!DATOS_CONECTADOS && <span className="demo-label">Módulos en integración</span>}</div>
          <div>
            <ControlTema theme={theme} setTheme={setTheme} />
            {estadoDatos === 'listo' && <CentroNotificaciones />}
            <span className="profile"><span>{perfil === 'gerente' ? 'GR' : 'AS'}</span><strong>{perfil === 'gerente' ? 'Gerente' : 'Asistente'}</strong></span>
          </div>
        </header>
        <main className="main-content" key={location.state?.fondo?.pathname || location.pathname}><Outlet /></main>
      </div>
      <nav className="mobile-nav" aria-label="Navegación móvil">
        {accesosMoviles[perfil].map((ruta) => menus[perfil].find(([to]) => to === ruta)).map(nav)}
        <button ref={trigger} className={'nav-item' + (open ? ' active' : '')} onClick={() => setOpen(!open)} aria-expanded={open}><Menu size={20} /><span>Más</span></button>
      </nav>
      {open && <div className={`sheet-backdrop ${closing ? 'closing' : ''}`} onClick={closeMenu}>
        <div ref={sheet} className="sheet" role="dialog" aria-modal="true" aria-label="Más opciones" onClick={event => event.stopPropagation()}>
          <div className="sheet-head"><strong>Más opciones</strong><button autoFocus onClick={closeMenu} aria-label="Cerrar menú"><X /></button></div>
          {menus[perfil].filter(([to]) => !accesosMoviles[perfil].includes(to)).map(nav)}
          <button className="nav-item" onClick={cerrarSesion}><LogOut size={20} /><span>Cerrar sesión</span></button>
        </div>
      </div>}
    </div>
  )
}
