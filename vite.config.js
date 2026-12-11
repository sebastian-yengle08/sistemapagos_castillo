import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Identificador de esta compilación: la app lo compara con /version.json para saber
// si hay una versión nueva publicada y recargarse sola (importante en celulares).
export default defineConfig(({ command }) => {
  const idCompilacion = command === 'build' ? String(Date.now()) : 'dev'
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        // Solo en `npm run dev`: atiende /api/reporte-mensual y /api/avisos-push con las mismas funciones que Vercel.
        // Lee las variables del servidor del entorno del proceso (no de archivos .env) y no existe en el build.
        name: 'api-local',
        apply: 'serve',
        configureServer(server) {
          // Las variables PÚBLICAS de Supabase (.env.local) se copian a process.env como hace Vercel; las del
          // servidor (llave de servicio, SMTP) deben venir del entorno de la terminal.
          const publicas = loadEnv(server.config.mode, server.config.envDir || process.cwd(), ['VITE_SUPABASE_', 'VITE_VAPID_PUBLIC_KEY'])
          for (const [k, v] of Object.entries(publicas)) process.env[k] ??= v
          for (const ruta of ['reporte-mensual', 'avisos-push', 'pago-directo']) {
            server.middlewares.use(`/api/${ruta}`, async (req, res) => {
              const { default: handler } = await server.ssrLoadModule(`/api/${ruta}.js`)
              await handler(req, res)
            })
          }
        },
      },
      {
        name: 'version-json',
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: idCompilacion }) })
        },
      },
    ],
    define: { __BUILD_ID__: JSON.stringify(idCompilacion) },
  }
})
