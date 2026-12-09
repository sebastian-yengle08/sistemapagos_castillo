import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { refrescar } from './data/store'
import { buscarVersionNueva } from './utils/actualizacion'

const raiz = createRoot(document.getElementById('root'))

// Los datos se cargan al iniciar sesión (AuthProvider): sin cuenta no se lee nada de la base
raiz.render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
)

// Al volver a la app (celulares: se pausa en segundo plano) se actualizan los datos
// y se comprueba si hay una versión nueva publicada.
function alVolver() {
  if (document.visibilityState === 'hidden') return
  refrescar()
  buscarVersionNueva()
}
document.addEventListener('visibilitychange', alVolver)
window.addEventListener('focus', alVolver)
window.addEventListener('pageshow', alVolver)
window.addEventListener('online', alVolver)
buscarVersionNueva()

// Se quitaron las notificaciones: se desregistran los service workers que hayan quedado instalados.
// También se borran las cachés antiguas para que no se siga mostrando una versión vieja de la app.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {})
}
if ('caches' in window) {
  window.caches.keys().then((claves) => Promise.all(claves.map((c) => window.caches.delete(c)))).catch(() => {})
}
