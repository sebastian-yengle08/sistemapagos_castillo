import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { useDatos } from './data/useDatos'
import { limpiarDatos, refrescarDatos } from './data/datosReales'
import Layout from './components/Layout'
import { DeudasPage } from './pages/DeudasPage'
import ReciboFormPage from './pages/ReciboFormPage'
import ReciboDetallePage from './pages/ReciboDetallePage'
import PagosPage from './pages/PagosPage'
import { ProveedoresPage } from './pages/AdministracionDemoPages'
import PrestamosPage from './pages/PrestamosPage'
import PrestamoFormPage from './pages/PrestamoFormPage'
import PrestamoDetallePage from './pages/PrestamoDetallePage'
import DashboardPage from './pages/DashboardPage'
import CalendarioPage from './pages/CalendarioPage'
import { EstadisticasPage, ReportesPage } from './pages/AnaliticaPages'
import ModulosPendientesPage from './pages/ModulosPendientesPage'
import './pages/operaciones.css'
const ANALITICAS_LISTAS = false

function SoloAsistente({ children }) {
  return useAuth().perfil === 'asistente' ? children : <Navigate to="/deudas" replace />
}
function SoloGerente({ children }) { return useAuth().perfil === 'gerente' ? children : <Navigate to="/" replace /> }
export default function RutasModulos() {
  const { usuarioId } = useAuth()
  const datos = useDatos()
  const location = useLocation()
  const fondo = location.state?.fondo
  useEffect(() => { refrescarDatos(); return limpiarDatos }, [usuarioId])
  return <>
    <Routes location={fondo || location}>
      <Route element={<Layout />}>
        <Route index element={ANALITICAS_LISTAS ? (datos.estado === 'listo' ? <DashboardPage /> : <EstadoDatos datos={datos} />) : <Navigate to="/deudas" replace />} />
        <Route path="*" element={<ModulosPendientesPage />} />
        <Route path="deudas" element={datos.estado === 'listo' ? <DeudasPage /> : <EstadoDatos datos={datos} />} />
        <Route path="pagos" element={datos.estado === 'listo' ? <PagosPage /> : <EstadoDatos datos={datos} />} />
        <Route path="proveedores" element={datos.estado === 'listo' ? <ProveedoresPage /> : <EstadoDatos datos={datos} />} />
        <Route path="prestamos" element={datos.estado === 'listo' ? <PrestamosPage /> : <EstadoDatos datos={datos} />} />
        <Route path="prestamos/nuevo" element={<SoloAsistente>{datos.estado === 'listo' ? <PrestamoFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="prestamos/:id/editar" element={<SoloAsistente>{datos.estado === 'listo' ? <PrestamoFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="prestamos/:id" element={datos.estado === 'listo' ? <PrestamoDetallePage /> : <EstadoDatos datos={datos} />} />
        <Route path="calendario" element={ANALITICAS_LISTAS && datos.estado === 'listo' ? <CalendarioPage /> : <ModulosPendientesPage />} />
        <Route path="estadisticas" element={<SoloGerente>{ANALITICAS_LISTAS && datos.estado === 'listo' ? <EstadisticasPage /> : <ModulosPendientesPage />}</SoloGerente>} />
        <Route path="reportes" element={<SoloGerente>{ANALITICAS_LISTAS && datos.estado === 'listo' ? <ReportesPage /> : <ModulosPendientesPage />}</SoloGerente>} />
        <Route path="recibos/nuevo" element={<SoloAsistente>{datos.estado === 'listo' ? <ReciboFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="recibos/:id/editar" element={<SoloAsistente>{datos.estado === 'listo' ? <ReciboFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="recibos/:id" element={datos.estado === 'listo' ? <ReciboDetallePage /> : <EstadoDatos datos={datos} />} />
      </Route>
    </Routes>
    {fondo && datos.estado === 'listo' && <Routes><Route path="recibos/:id" element={<ReciboDetallePage />} /></Routes>}
  </>
}
function EstadoDatos({ datos }) {
  return datos.estado === 'error' ? <div role="alert"><p>{datos.error}</p><button className="btn btn-secondary" onClick={refrescarDatos}>Reintentar</button></div> : <p role="status">Cargando obligaciones…</p>
}
