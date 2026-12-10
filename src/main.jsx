import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
// Fuentes locales en WOFF2: Manrope (títulos y cifras) e Inter (interfaz).
import '@fontsource-variable/manrope'
import '@fontsource-variable/inter'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { buscarVersionNueva } from './utils/actualizacion'
import { registrarServiceWorker } from './utils/push'

// Retira la copia financiera del prototipo si quedó en este navegador.
try { localStorage.removeItem('pagosCastillo.demo.datos.v2') } catch { /* almacenamiento no disponible */ }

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

montar()

// Al volver a la app (celulares: se pausa en segundo plano) se actualizan los datos
// y se comprueba si hay una versión nueva publicada.
function alVolver() {
  if (document.visibilityState === 'hidden') return
  buscarVersionNueva()
}
document.addEventListener('visibilitychange', alVolver)
window.addEventListener('focus', alVolver)
window.addEventListener('pageshow', alVolver)
window.addEventListener('online', alVolver)
buscarVersionNueva()

// Service worker de los avisos al dispositivo (no guarda caché ni intercepta solicitudes)
registrarServiceWorker()
