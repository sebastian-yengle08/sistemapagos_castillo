import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// Fuentes locales en WOFF2: Manrope (títulos y cifras) e Inter (interfaz).
import '@fontsource-variable/manrope'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { iniciarDatos, iniciarSincronizacion, refrescar } from './data/store'
import { DATOS_CONECTADOS } from './config/integracion'
import { buscarVersionNueva } from './utils/actualizacion'

const raiz = createRoot(document.getElementById('root'))
const montar = () =>
  raiz.render(
    <StrictMode>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </StrictMode>,
  )

if (DATOS_CONECTADOS) {
  raiz.render(
    <p className="grid min-h-screen place-items-center text-lg font-semibold text-suave" role="status">
      Cargando Pagos Castillo…
    </p>,
  )
  // Primero se cargan los datos y luego se muestra la app
  iniciarDatos().then(() => {
    iniciarSincronizacion() // los cambios de otros dispositivos aparecen solos
    montar()
  })
} else {
  // Etapa 3.1.C: no se cargan ni sincronizan datos financieros locales; solo el ingreso y el armazón
  montar()
}

// Al volver a la app (celulares: se pausa en segundo plano) se actualizan los datos
// y se comprueba si hay una versión nueva publicada.
function alVolver() {
  if (document.visibilityState === 'hidden') return
  if (DATOS_CONECTADOS) refrescar()
  buscarVersionNueva()
}
document.addEventListener('visibilitychange', alVolver)
window.addEventListener('focus', alVolver)
window.addEventListener('pageshow', alVolver)
window.addEventListener('online', alVolver)
buscarVersionNueva()
