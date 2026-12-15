// Recorrido de las pantallas reales con datos y Brick simulados, sin red externa.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium, webkit } from 'playwright'

const server=await createServer({configFile:false,server:{host:'127.0.0.1',port:0},plugins:[{
  name:'solicitud-aislada',enforce:'pre',
  resolveId(source,importer) {
    if(source==='/entrada-solicitud') return '\0entrada-solicitud'
    if(importer?.includes('/src/') && source.endsWith('/pagoDirecto/cliente')) return '\0cliente-solicitud'
    if(importer?.endsWith('/pagoDirecto/Solicitudes.jsx') && source==='./cliente') return '\0cliente-solicitud'
    if(importer?.endsWith('/pagoDirecto/Solicitudes.jsx') && source==='./BrickTarjeta') return '\0brick-solicitud'
    if(importer?.includes('/src/') && source.endsWith('/data/useDatos')) return '\0datos-solicitud'
    if(importer?.includes('/src/') && source.endsWith('/data/datosReales')) return '\0operaciones-solicitud'
    if(importer?.includes('/src/') && source.endsWith('/context/AuthContext')) return '\0rol-solicitud'
  },
  load(id) {
    if(id==='\0rol-solicitud') return `export const useAuth=()=>({perfil:location.search.includes('gerente')?'gerente':'asistente'})`
    if(id==='\0operaciones-solicitud') return `export const refrescarDatos=async()=>{}; export const operaciones={};`
    if(id==='\0datos-solicitud') return `export const useDatos=()=>({medios:[],proveedores:[{id:'p1',nombre:'Proveedor de prueba'}],recibos:[{id:'r1',tipo:'Proveedor',estado:'Pendiente',proveedorId:'p1',monto:25,empresa:'Proveedor de prueba',concepto:'Compra de materiales',codigo:'P1',fechaLimite:'2026-12-20'}]})`
    if(id==='\0brick-solicitud') return `import React from 'react'; export default function Brick({onEnviar}) {return React.createElement('button',{onClick:()=>onEnviar({token:'test',installments:1,payment_method_id:'visa',payer:{email:'a@b.test'}})},'Pagar ahora')}`
    if(id==='\0cliente-solicitud') return `
      const id='00000000-0000-4000-8000-000000000001';
      window.envios=[]; window.solicitud=JSON.parse(localStorage.getItem('solicitud')||'null');
      const guardar=()=>localStorage.setItem('solicitud',JSON.stringify(window.solicitud));
      export const configDirecto={ok:true,modo:'sandbox',proveedorId:'p1',publicKey:'TEST-sintetica'};
      export const useEstadoDirecto=()=>({entorno:'sandbox',modalidad_inmediata:true,solicitudes_habilitadas:true,reservas_habilitadas:false,capturas_habilitadas:false});
      export const pagoDirecto={
        listarSolicitudes:async()=>({ok:true,datos:window.solicitud?[window.solicitud]:[]}),
        solicitarAutorizacion:async(reciboId)=>{window.envios.push({accion:'solicitar',reciboId});window.solicitud={id,recibo_id:reciboId,monto:25,estado:'pendiente'};guardar();return {ok:true,datos:window.solicitud}},
        rechazarSolicitud:async()=>{window.solicitud.estado='rechazada';guardar();return {ok:true,datos:window.solicitud}},
        pagarSolicitud:async(_id,tarjeta)=>{window.envios.push({accion:'pagar',tarjeta});window.solicitud.estado='confirmada';guardar();return {ok:true,datos:{fase:'confirmada'}}},
        conciliar:async()=>({ok:true}),consultar:async()=>({ok:false}),estado:async()=>({ok:true,datos:{entorno:'sandbox'}}),
      };`
    if(id==='\0entrada-solicitud') return `
      import React from 'react';import{createRoot}from'react-dom/client';import{MemoryRouter,Routes,Route}from'react-router-dom';
      import ReciboDetallePage from '/src/pages/ReciboDetallePage.jsx';import {ConfiguracionPage} from '/src/pages/ConfiguracionDemoPage.jsx';
      import '/src/index.css';import '/src/pages/operaciones.css';
      createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,{initialEntries:[location.search.includes('gerente')?'/configuracion':'/recibos/r1']},React.createElement(Routes,null,React.createElement(Route,{path:'/recibos/:id',element:React.createElement(ReciboDetallePage)}),React.createElement(Route,{path:'/configuracion',element:React.createElement(ConfiguracionPage)}))));`
  },
  configureServer(s){s.middlewares.use((req,res,next)=>{if(req.url?.startsWith('/prueba-solicitud')){res.setHeader('Content-Type','text/html');res.end('<div id="root"></div><script type="module" src="/entrada-solicitud"></script>');return}next()})}
}]})
await server.listen()
const origin=`http://127.0.0.1:${server.httpServer.address().port}`
const motor=process.env.PLAYWRIGHT_DIRECT_ENGINE==='webkit'?webkit:chromium
const browser=await motor.launch({headless:true,...(process.env.PLAYWRIGHT_DIRECT_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_DIRECT_EXECUTABLE}:{})})
try {
  const context=await browser.newContext({serviceWorkers:'block',viewport:process.env.PLAYWRIGHT_DIRECT_ENGINE==='webkit'?{width:390,height:844}:{width:1280,height:800}})
  await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
  const page=await context.newPage()
  const apariencia=async()=>{await page.goto(`${origin}/prueba-solicitud?gerente`);await page.getByRole('button',{name:/Apariencia/}).click();await page.getByRole('heading',{name:'Apariencia'}).waitFor()}
  // Sin solicitudes, Apariencia del gerente no muestra nada de autorizaciones.
  await apariencia()
  await page.waitForTimeout(300)
  assert.equal(await page.getByRole('heading',{name:'Solicitudes pendientes'}).count(),0)
  // Asistente: Pagar envía la solicitud directo y el botón queda en "Procesando pago".
  await page.goto(`${origin}/prueba-solicitud?asistente`)
  await page.getByRole('button',{name:'Pagar',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Registrar pago manual'}).count(),0)
  await page.getByRole('button',{name:'Pagar',exact:true}).click()
  const procesando=page.getByRole('button',{name:'Procesando pago'})
  await procesando.waitFor()
  assert.ok(await procesando.isDisabled())
  assert.deepEqual(await page.evaluate(()=>window.envios),[{accion:'solicitar',reciboId:'r1'}])
  assert.equal(await page.getByText(/gerente/i).count(),0)
  // Gerente: el panel aparece en Apariencia; al rechazar desaparece.
  await apariencia()
  await page.getByRole('heading',{name:'Solicitudes pendientes'}).waitFor()
  await page.getByRole('button',{name:'Rechazar solicitud'}).click()
  await page.getByRole('heading',{name:'Solicitudes pendientes'}).waitFor({state:'detached'})
  // Asistente: ve la falla y puede reintentar.
  await page.goto(`${origin}/prueba-solicitud?asistente`)
  await page.getByRole('button',{name:'Ocurrió una falla al realizar el pago'}).waitFor()
  await page.getByRole('button',{name:'Pagar',exact:true}).click({timeout:8000})
  await page.getByRole('button',{name:'Procesando pago'}).waitFor()
  // Gerente: aprueba y paga con tarjeta.
  await apariencia()
  await page.getByRole('button',{name:'Aprobar y pagar'}).click()
  const modal=page.getByRole('dialog',{name:'Aprobar y pagar'})
  await modal.getByText('Esta acción genera un cobro inmediato.').waitFor()
  assert.equal(await modal.getByRole('button',{name:'Pagar ahora'}).count(),0)
  await modal.getByRole('checkbox').check()
  await modal.getByRole('button',{name:'Pagar ahora'}).click()
  await page.getByText('Pago confirmado.',{exact:true}).waitFor()
  assert.equal((await page.evaluate(()=>window.envios)).length,1)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))
  // Asistente: resultado final.
  await page.goto(`${origin}/prueba-solicitud?asistente`)
  const exito=page.getByRole('button',{name:'Pago realizado con éxito'})
  await exito.waitFor()
  assert.equal(await exito.getAttribute('aria-disabled'),'true')
  console.log(`Recorrido asistente y gerente verificado en ${process.env.PLAYWRIGHT_DIRECT_ENGINE || 'chromium'}`)
} finally {await browser.close();await server.close()}
