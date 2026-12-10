// Rutas de la aplicación. Nada se muestra sin una sesión de Supabase con un perfil (gerente | asistente) confirmado.
import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AvisoError from './components/AvisoError'
import LoginPage from './pages/LoginPage'

// Los módulos financieros (con el almacén local) solo se cargan cuando los datos reales estén conectados (3.1.D)
const RutasModulos = lazy(() => import('./RutasModulos'))

const Cargando = () => (
  <p className="grid min-h-dvh place-items-center text-lg font-semibold text-suave" role="status">
    Verificando tu sesión…
  </p>
)

export default function App() {
  const { estado, perfil, usuarioId } = useAuth()

  if (estado === 'cargando') return <Cargando />
  // Sin sesión, sin configuración o sin poder verificar el perfil: solo la pantalla de ingreso. Nunca se concede por defecto.
  if (estado !== 'activa' || !perfil) return <><LoginPage /><AvisoError /></>

  return (
    <Suspense fallback={<Cargando />}>
      <AvisoError />
      <RutasModulos key={usuarioId} />
    </Suspense>
  )
}
