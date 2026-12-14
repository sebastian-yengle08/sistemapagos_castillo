// Navegador aislado: datos sintéticos y backend simulado, sin acceso a servicios externos.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium, webkit } from 'playwright'

const server = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'pago-directo-aislado', enforce: 'pre',
  resolveId(source, importer) {
    if (source === '/entrada-directa') return '\0entrada-directa'
    if (importer?.endsWith('/pages/AutorizacionesPage.jsx') && source === '../pagoDirecto/BrickTarjeta') return '\0brick-prueba'
    if (importer?.includes('/src/') && source.endsWith('/data/useDatos')) return '\0datos-directos'
    if (importer?.includes('/src/') && source.endsWith('/data/datosReales')) return '\0operaciones-directas'
    if (importer?.endsWith('/pages/MediosPage.jsx') && source.endsWith('/context/AuthContext')) return '\0rol-directo'
    if (importer?.endsWith('/pagoDirecto/cliente.js') && source === './servicio.js') return '\0cliente-directo'
    if (importer?.endsWith('/pagoDirecto/cliente.js') && source === '../auth/cliente') return '\0sesion-directa'
  },
  transform(code, id) {
    if (!id.endsWith('/src/pagoDirecto/cliente.js')) return
    return code.replace(/^export const configDirecto = leerConfigDirecto\(.*\)$/m, "export { configDirecto } from './servicio.js'; import { configDirecto } from './servicio.js'")
  },
  load(id) {
    if (id === '\0rol-directo') return `export const useAuth = () => ({perfil:location.search.includes('gerente') ? 'gerente' : 'asistente'})`
    if (id === '\0sesion-directa') return 'export const cliente = null'
    if (id === '\0datos-directos') return `export const useDatos = () => ({ medios: [], proveedores: [{id:'p1',nombre:'Proveedor de prueba'}], recibos: [
      {id:'r1',tipo:'Proveedor',estado:'Pendiente',proveedorId:'p1',monto:25,empresa:'Proveedor de prueba',codigo:'P1',fechaLimite:'2026-12-20',...(location.search.includes('discrepante') ? {transaccion:{id:'00000000-0000-4000-8000-000000000001',recibo_id:'r1',pasarela:'mercadopago_directo',directo_fase:'incierta',monto:25}} : {})},
      {id:'r2',tipo:'Servicio',estado:'Pendiente',proveedorId:'p1',monto:25,empresa:'Servicio de prueba',codigo:'S1',fechaLimite:'2026-12-20'} ] })`
    if (id === '\0operaciones-directas') return `export const refrescarDatos = async () => {}; export const operaciones = {};`
    if (id === '\0brick-prueba') return `import React from 'react'; export default function Brick({onEnviar}) { return React.createElement('button',{onClick:()=>onEnviar({token:'test', installments:1, payment_method_id:'visa', payer:{email:'a@b.test'}})},'Enviar prueba') }`
    if (id === '\0cliente-directo') return `
      window.mutaciones = [];
      const flags = new URLSearchParams(location.search);
      export const configDirecto = {ok: !flags.has('bloqueado'), modo: flags.has('productivo') ? 'produccion' : 'sandbox', proveedorId:'p1', publicKey:'TEST-sintetica'};
      const estado = async () => flags.has('incompleto') ? {ok:false} : ({ok:true,datos:{
        entorno: flags.has('modo-distinto') ? 'sandbox' : configDirecto.modo,
        reservas_habilitadas: !flags.has('servidor-apagado'),
        capturas_habilitadas: !flags.has('servidor-apagado'),
      }});
      const respuestaFinal = fase => ({ok:true, datos:{id:'00000000-0000-4000-8000-000000000001',recibo_id:'r1',fase,monto:25}});
      export const crearServicioPagoDirecto = () => ({
        estado,
        listar:async()=>({ok:true,datos:location.search.includes('api-autorizada') ? [{id:'00000000-0000-4000-8000-000000000001',recibo_id:'r1',fase:'autorizada',monto:25,vence_en:'2999-01-01T00:00:00Z'}] : []}), consultar:async()=>({ok:false,codigo:'no_encontrada'}),
        reservar:async()=>location.search.includes('reserva-incierta') ? {ok:false,codigo:'sin_respuesta',http:0,incierto:true} : {ok:false,codigo:'pagos_directos_deshabilitados',http:503,incierto:false},
        recuperarRecibo:async()=>({ok:false,codigo:'sin_respuesta'}),
        capturar:async(id)=>{window.mutaciones.push(id);return flags.has('captura-ok') ? respuestaFinal('confirmada') : flags.has('incierto') ? {ok:false,codigo:'sin_respuesta',http:0,incierto:true} : {ok:false,codigo:'pagos_directos_deshabilitados',http:503,incierto:false}},
        cancelar:async()=>respuestaFinal('cancelada'),
        conciliar:async()=>respuestaFinal('confirmada'),
        recuperarTransaccion:async()=>({ok:false,codigo:'sin_respuesta'}),
      });`
    if (id === '\0entrada-directa') return `
      import React from 'react'; import {createRoot} from 'react-dom/client'; import {MemoryRouter, Routes, Route} from 'react-router-dom';
      import MediosPage from '/src/pages/MediosPage.jsx';
      import '/src/index.css'; import '/src/pages/operaciones.css'; import AutorizacionesPage from '/src/pages/AutorizacionesPage.jsx';
      import {PagoDirectoDetalle} from '/src/pagoDirecto/componentes.jsx';
      const r={id:'r1',tipo:'Proveedor',proveedorId:'p1',estado:'Pendiente',empresa:'Proveedor de prueba',transaccion:location.search.includes('sin-reserva') ? null : {id:'00000000-0000-4000-8000-000000000001',recibo_id:'r1',pasarela:'mercadopago_directo',directo_fase:'autorizada',monto:25,vence_en:location.search.includes('vencida') ? '2020-01-01T00:00:00Z' : '2999-01-01T00:00:00Z'}};
      const contenido=location.search.includes('gerente') ? React.createElement(AutorizacionesPage) : React.createElement(PagoDirectoDetalle,{recibo:r,perfil:'asistente'});
      createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,{initialEntries:[location.search.includes('medios') ? '/metodos' : '/']},React.createElement(Routes,null,
        React.createElement(Route,{path:'/metodos',element:React.createElement(MediosPage)}),
        React.createElement(Route,{path:'/metodos/autorizaciones',element:React.createElement(AutorizacionesPage)}),
        React.createElement(Route,{path:'/',element:contenido}))));`
  },
  configureServer(s) { s.middlewares.use((req,res,next) => { if (req.url?.startsWith('/prueba-directa')) { res.setHeader('Content-Type','text/html'); res.end('<div id="root"></div><script type="module" src="/entrada-directa"></script>'); return } next() }) },
}] })
await server.listen()
const origin = `http://127.0.0.1:${server.httpServer.address().port}`
const motor = process.env.PLAYWRIGHT_DIRECT_ENGINE === 'webkit' ? webkit : chromium
const browser = await motor.launch({headless:true, executablePath:process.env.PLAYWRIGHT_DIRECT_EXECUTABLE || process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})
try {
  const context = await browser.newContext({serviceWorkers:'block',hasTouch:true})
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
  const page = await context.newPage()
  await page.goto(`${origin}/prueba-directa?medios&gerente`)
  await page.getByRole('heading',{name:'Medios de pago'}).waitFor()
  await page.getByRole('link',{name:'Gestionar autorizaciones'}).click()
  await page.getByRole('heading',{name:'Gestionar autorizaciones'}).waitFor()
  await page.getByText('Entorno de prueba Sandbox: no hay cobro real.').waitFor()
  await page.goto(`${origin}/prueba-directa?medios&asistente`)
  await page.getByRole('heading',{name:'Medios de pago'}).waitFor()
  assert.equal(await page.getByRole('link',{name:'Gestionar autorizaciones'}).count(),0)
  await page.goto(`${origin}/prueba-directa?asistente&captura-ok&productivo`)
  await page.getByRole('button',{name:'Pagar',exact:true}).click()
  await page.getByRole('button',{name:/Confirmar pago/}).press('Enter')
  await page.getByRole('status').filter({hasText:'Mercado Pago confirmó la captura'}).waitFor()
  assert.equal((await page.evaluate(()=>window.mutaciones)).length,1)
  await page.goto(`${origin}/prueba-directa?asistente&incierto`)
  await page.getByRole('button',{name:'Pagar',exact:true}).click()
  await page.getByRole('button',{name:/Confirmar pago/}).click()
  await page.getByText('No hubo respuesta del servidor.',{exact:false}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Pagar',exact:true}).isDisabled(),true)
  assert.equal(await page.getByRole('button',{name:'Conciliar con Mercado Pago'}).count(),1)
  await page.goto(`${origin}/prueba-directa?gerente&reserva-incierta`)
  await page.getByRole('button',{name:'Autorizar'}).click()
  await page.getByRole('dialog',{name:'Autorizar reserva'}).getByRole('button',{name:'Enviar prueba'}).click()
  await page.getByText('No se encontró un estado registrado',{exact:false}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Autorizar'}).isDisabled(),true)
  await page.goto(`${origin}/prueba-directa?gerente&api-autorizada`)
  await page.getByText('Fondos reservados').waitFor()
  assert.equal(await page.getByRole('button',{name:'Autorizar'}).count(),0)
  await page.getByRole('button',{name:'Cancelar reserva',exact:true}).click()
  await page.getByRole('dialog',{name:'Cancelar reserva'}).getByRole('button',{name:'Sí, cancelar reserva'}).click()
  await page.getByText('Reserva cancelada',{exact:true}).waitFor()
  await page.goto(`${origin}/prueba-directa?gerente&api-autorizada&discrepante`)
  await page.getByRole('button',{name:'Conciliar',exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Cancelar reserva'}).count(),0)
  await page.getByRole('button',{name:'Conciliar',exact:true}).click()
  await page.getByText('Pago confirmado',{exact:true}).waitFor()
  await page.goto(`${origin}/prueba-directa?gerente`)
  await page.getByText('Proveedor de prueba').first().waitFor()
  assert.equal(await page.getByRole('button',{name:'Autorizar'}).count(),1)
  assert.equal(await page.getByText('Servicio de prueba').count(),0)
  await page.setViewportSize({width:390,height:844})
  await page.getByRole('button',{name:'Autorizar'}).tap()
  await page.getByRole('dialog',{name:'Autorizar reserva'}).waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('dialog',{name:'Autorizar reserva'}).waitFor({state:'hidden'})
  await page.setViewportSize({width:320,height:568})
  const autorizar = page.getByRole('button',{name:'Autorizar'})
  assert.ok((await autorizar.boundingBox()).height >= 44)
  await autorizar.click()
  const dialogo = page.getByRole('dialog',{name:'Autorizar reserva'})
  const cerrar = dialogo.getByRole('button',{name:'Cerrar'})
  assert.ok((await cerrar.boundingBox()).height >= 44)
  assert.ok((await cerrar.boundingBox()).width >= 44)
  await dialogo.getByRole('button',{name:'Enviar prueba'}).click()
  const aviso = page.getByRole('alert').filter({hasText:'Los pagos directos están deshabilitados'})
  await aviso.waitFor()
  await page.waitForFunction(() => document.activeElement?.getAttribute('role') === 'alert')
  assert.equal(await aviso.evaluate((e) => e === document.activeElement),true)
  await page.goto(`${origin}/prueba-directa?gerente&bloqueado`)
  await page.getByText('Pago directo no disponible').waitFor()
  assert.equal(await page.getByRole('button',{name:'Autorizar'}).count(),0)
  await page.goto(`${origin}/prueba-directa?asistente&bloqueado`)
  await page.getByText('Fondos reservados').waitFor()
  assert.equal(await page.getByRole('button',{name:'Pagar',exact:true}).count(),0)
  await page.goto(`${origin}/prueba-directa?gerente&productivo&servidor-apagado`)
  await page.getByText('Entorno productivo.').waitFor()
  await page.getByText('Nuevas reservas deshabilitadas',{exact:false}).waitFor()
  assert.ok(await page.getByRole('button',{name:'Autorizar'}).isDisabled())
  await page.goto(`${origin}/prueba-directa?asistente&productivo&servidor-apagado`)
  await page.getByText('Fondos reservados').waitFor()
  assert.equal(await page.getByRole('button',{name:'Pagar',exact:true}).count(),0)
  await page.goto(`${origin}/prueba-directa?gerente&incompleto`)
  await page.getByText('Verificando configuración del servidor.').waitFor()
  assert.ok(await page.getByRole('button',{name:'Autorizar'}).isDisabled())
  await page.goto(`${origin}/prueba-directa?gerente&productivo&modo-distinto`)
  await page.getByText('Verificando configuración del servidor.').waitFor()
  assert.ok(await page.getByRole('button',{name:'Autorizar'}).isDisabled())
  await page.goto(`${origin}/prueba-directa?asistente&sin-reserva`)
  await page.getByText('Solicita al gerente que autorice una reserva antes de pagar.').waitFor()
  assert.equal(await page.getByRole('button',{name:'Pagar',exact:true}).isDisabled(),true)
  await page.goto(`${origin}/prueba-directa?asistente&vencida`)
  await page.getByText('Reserva vencida').waitFor()
  assert.equal(await page.getByRole('button',{name:'Pagar',exact:true}).isDisabled(),true)
  assert.equal(await page.getByRole('button',{name:'Conciliar con Mercado Pago'}).count(),1)
  await page.goto(`${origin}/prueba-directa?asistente`)
  await page.getByRole('button',{name:'Pagar',exact:true}).click()
  await page.getByRole('button',{name:/Confirmar pago/}).click()
  await page.getByText('Los pagos directos están deshabilitados. No se realizó ninguna operación.').waitFor()
  assert.equal((await page.evaluate(()=>window.mutaciones)).length,1)
  assert.equal(await page.getByRole('button',{name:'Pagar',exact:true}).count(),0)
  console.log('Pago directo aislado: elegibilidad, roles, acciones deshabilitadas y rechazo del backend OK')
} finally { await browser.close(); await server.close() }
