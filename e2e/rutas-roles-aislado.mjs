// Verifica el enrutador real con páginas y sesiones sintéticas.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0},plugins:[{
  name:'rutas-aisladas',enforce:'pre',
  resolveId(source,importer){
    if(source==='/entrada-rutas') return '\0entrada-rutas'
    if(importer?.endsWith('/src/RutasModulos.jsx')) {
      if(source==='./context/AuthContext') return '\0auth-rutas'
      if(source==='./data/useDatos') return '\0datos-rutas'
      if(source==='./data/datosReales') return '\0operaciones-rutas'
      if(source==='./components/Layout') return '\0layout-rutas'
      if(source.startsWith('./pages/') && !source.endsWith('.css')) return '\0pagina-rutas'
    }
  },
  load(id){
    if(id==='\0auth-rutas') return `export const useAuth=()=>({perfil:location.search.includes('gerente')?'gerente':'asistente',usuarioId:'sintetico'})`
    if(id==='\0datos-rutas') return `export const useDatos=()=>({estado:'listo'})`
    if(id==='\0operaciones-rutas') return `export const refrescarDatos=()=>{}; export const limpiarDatos=()=>{}`
    if(id==='\0layout-rutas') return `import React from 'react';import {Outlet,useLocation} from 'react-router-dom';export default function Layout(){return React.createElement(React.Fragment,null,React.createElement('span',{id:'ruta-actual'},useLocation().pathname),React.createElement(Outlet))}`
    if(id==='\0pagina-rutas') return `import React from 'react';export default function Pagina(){return React.createElement('p',null,'Página autorizada')};export const DeudasPage=Pagina,ProveedoresPage=Pagina,EstadisticasPage=Pagina,ReportesPage=Pagina,ConfiguracionPage=Pagina`
    if(id==='\0entrada-rutas') return `import React from 'react';import {createRoot} from 'react-dom/client';import {MemoryRouter} from 'react-router-dom';import Rutas from '/src/RutasModulos.jsx';const ruta=location.search.includes('autorizar')?'/metodos/autorizaciones':'/recibos/nuevo';createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,{initialEntries:[ruta]},React.createElement(Rutas)))`
  },
  configureServer(s){s.middlewares.use((req,res,next)=>{if(req.url?.startsWith('/prueba-rutas')){res.setHeader('Content-Type','text/html');res.end('<div id="root"></div><script type="module" src="/entrada-rutas"></script>');return}next()})},
}]})
await server.listen()
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})
try{
  const context=await browser.newContext({serviceWorkers:'block'})
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
  const page=await context.newPage()
  for(const query of ['gerente&autorizar','asistente&autorizar','gerente&recibo','asistente&recibo']){
    await page.goto(`${origin}/prueba-rutas?${query}`)
    await page.getByText('Página autorizada').waitFor()
    const esperado=query==='gerente&autorizar'?'/metodos/autorizaciones':query==='asistente&recibo'?'/recibos/nuevo':'/deudas'
    assert.equal(await page.locator('#ruta-actual').textContent(),esperado)
  }
  console.log('Rutas de gerente y asistente renderizadas sin errores')
}finally{await browser.close();await server.close()}
