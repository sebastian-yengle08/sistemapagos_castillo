// Comprueba los formularios emergentes con datos sintéticos y sin conexión externa.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const server = await createServer({configFile:false,server:{host:'127.0.0.1',port:0},plugins:[{
  name:'formularios-aislados',enforce:'pre',
  resolveId(source,importer) {
    if(source==='/entrada-formularios') return '\0entrada-formularios'
    if(importer?.includes('/src/') && source.endsWith('/data/useDatos')) return '\0datos-formularios'
    if(importer?.includes('/src/') && source.endsWith('/data/datosReales')) return '\0operaciones-formularios'
  },
  load(id) {
    if(id==='\0datos-formularios') return `export const useDatos=()=>({recibos:[],prestamos:[],proveedores:[]})`
    if(id==='\0operaciones-formularios') return `export const buscarDuplicado=()=>null; export const obtenerRecibo=()=>null; export const operaciones={}; export const refrescarDatos=async()=>{}`
    if(id==='\0entrada-formularios') return `
      import React from 'react'; import {createRoot} from 'react-dom/client'; import {MemoryRouter,Routes,Route} from 'react-router-dom';
      import '/src/index.css'; import ReciboFormPage from '/src/pages/ReciboFormPage.jsx'; import PrestamoFormPage from '/src/pages/PrestamoFormPage.jsx';
      const esPrestamo=location.search.includes('prestamo'); const ruta=esPrestamo?'/prestamos/nuevo':'/recibos/nuevo';
      createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,{initialEntries:['/deudas',{pathname:ruta,state:{fondo:{pathname:'/deudas'},origen:'/deudas'}}]},
        React.createElement(Routes,null,React.createElement(Route,{path:'/deudas',element:React.createElement('p',null,'Listado de obligaciones')}),React.createElement(Route,{path:'/prestamos',element:React.createElement('p',null,'Listado de préstamos')}),
        React.createElement(Route,{path:ruta,element:React.createElement(esPrestamo?PrestamoFormPage:ReciboFormPage)}))));`
  },
  configureServer(s) {s.middlewares.use((req,res,next)=>{if(req.url?.startsWith('/prueba-formularios')){res.setHeader('Content-Type','text/html');res.end('<div id="root"></div><script type="module" src="/entrada-formularios"></script>');return}next()})},
}]})
await server.listen()
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})
try {
  const context=await browser.newContext({serviceWorkers:'block'})
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
  const page=await context.newPage()
  for(const tipo of ['recibo','prestamo']) {
    await page.goto(`${origin}/prueba-formularios?${tipo}`)
    const dialogo=page.getByRole('dialog')
    await dialogo.waitFor()
    assert.ok(await dialogo.locator('form').isVisible())
    await page.keyboard.press('Escape')
    await page.getByText(tipo==='prestamo'?'Listado de préstamos':'Listado de obligaciones').waitFor()
  }
  console.log('Formularios emergentes de obligación y préstamo: apertura y cierre OK')
} finally {await browser.close();await server.close()}
