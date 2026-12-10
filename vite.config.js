import { defineConfig } from 'vite'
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
        // Solo en `npm run dev`: atiende /api/reporte-mensual con la misma función que Vercel, para probar en local.
        // Lee las variables del servidor del entorno del proceso (no de archivos .env) y no existe en el build.
        name: 'api-local',
        apply: 'serve',
        configureServer(server) {
          server.middlewares.use('/api/reporte-mensual', async (req, res) => {
            const { default: handler } = await server.ssrLoadModule('/api/reporte-mensual.js')
            await handler(req, res)
          })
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
