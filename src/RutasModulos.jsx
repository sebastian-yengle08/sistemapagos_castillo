import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { useDatos } from './data/useDatos'
import { limpiarDatos, refrescarDatos } from './data/datosReales'
import Layout from './components/Layout'
import { DeudasPage } from './pages/DeudasPage'
import ReciboFormPage from './pages/ReciboFormPage'
import ReciboDetallePage from './pages/ReciboDetallePage'
import { ProveedoresPage } from './pages/AdministracionDemoPages'
import PrestamosPage from './pages/PrestamosPage'
import PrestamoFormPage from './pages/PrestamoFormPage'
import PrestamoDetallePage from './pages/PrestamoDetallePage'
import DashboardPage from './pages/DashboardPage'
import { EstadisticasPage, ReportesPage } from './pages/AnaliticaPages'
import { ConfiguracionPage } from './pages/ConfiguracionDemoPage'
import MediosPage from './pages/MediosPage'
import AutorizacionesPage from './pages/AutorizacionesPage'
import HistorialPage from './pages/HistorialPage'
import ModulosPendientesPage from './pages/ModulosPendientesPage'
import './pages/operaciones.css'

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
        <Route index element={<Navigate to="/deudas" replace />} />
        <Route path="dashboard" element={datos.estado === 'listo' ? <DashboardPage /> : <EstadoDatos datos={datos} />} />
        <Route path="*" element={<ModulosPendientesPage />} />
        <Route path="deudas" element={datos.estado === 'listo' ? <DeudasPage /> : <EstadoDatos datos={datos} />} />
        {/* Las obligaciones pagadas solo se consultan en el reporte mensual PDF: la antigua ruta redirige. */}
        <Route path="pagos" element={<Navigate to="/deudas" replace />} />
        <Route path="pagos/*" element={<Navigate to="/deudas" replace />} />
        <Route path="proveedores" element={datos.estado === 'listo' ? <ProveedoresPage /> : <EstadoDatos datos={datos} />} />
        <Route path="prestamos" element={datos.estado === 'listo' ? <PrestamosPage /> : <EstadoDatos datos={datos} />} />
        <Route path="prestamos/nuevo" element={<SoloAsistente>{datos.estado === 'listo' ? <PrestamoFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="prestamos/:id/editar" element={<SoloAsistente>{datos.estado === 'listo' ? <PrestamoFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="prestamos/:id" element={datos.estado === 'listo' ? <PrestamoDetallePage /> : <EstadoDatos datos={datos} />} />
        <Route path="calendario" element={<Navigate to="/deudas" replace />} />
        <Route path="configuracion" element={datos.estado === 'listo' ? <ConfiguracionPage /> : <EstadoDatos datos={datos} />} />
        <Route path="metodos" element={datos.estado === 'listo' ? <MediosPage /> : <EstadoDatos datos={datos} />} />
        <Route path="metodos/autorizaciones" element={<SoloGerente>{datos.estado === 'listo' ? <AutorizacionesPage /> : <EstadoDatos datos={datos} />}</SoloGerente>} />
        <Route path="estadisticas" element={<SoloGerente>{datos.estado === 'listo' ? <EstadisticasPage /> : <EstadoDatos datos={datos} />}</SoloGerente>} />
        <Route path="reportes" element={<SoloGerente>{datos.estado === 'listo' ? <ReportesPage /> : <EstadoDatos datos={datos} />}</SoloGerente>} />
        <Route path="historial" element={<SoloGerente><HistorialPage /></SoloGerente>} />
        <Route path="recibos/nuevo" element={<SoloAsistente>{datos.estado === 'listo' ? <ReciboFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="recibos/:id/editar" element={<SoloAsistente>{datos.estado === 'listo' ? <ReciboFormPage /> : <EstadoDatos datos={datos} />}</SoloAsistente>} />
        <Route path="recibos/:id" element={datos.estado === 'listo' ? <ReciboDetallePage /> : <EstadoDatos datos={datos} />} />
      </Route>
    </Routes>
    {fondo && datos.estado === 'listo' && <Routes>
      <Route path="recibos/nuevo" element={<SoloAsistente><ReciboFormPage /></SoloAsistente>} />
      <Route path="prestamos/nuevo" element={<SoloAsistente><PrestamoFormPage /></SoloAsistente>} />
      <Route path="recibos/:id" element={<ReciboDetallePage />} />
      <Route path="*" element={null} />
    </Routes>}
  </>
}
function EstadoDatos({ datos }) {
  return datos.estado === 'error' ? <div role="alert"><p>{datos.error}</p><button className="btn btn-secondary" onClick={refrescarDatos}>Reintentar</button></div> : <p role="status">Cargando obligaciones…</p>
}
