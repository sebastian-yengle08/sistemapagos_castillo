// Recorridos de interfaz aislados: no usa Supabase ni servicios externos.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const servidor = await createServer({ configFile: false, server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'datos-administrativos-prueba', enforce: 'pre',
  resolveId(source, importer) {
    if (source === '/entrada-admin') return '\0entrada-admin'
    if (importer?.includes('/src/') && source.endsWith('/data/datosReales')) return '\0datos-admin'
    if (importer?.includes('/src/') && source.endsWith('/data/useDatos')) return '\0uso-admin'
    if (importer?.includes('/src/') && source.endsWith('/context/AuthContext')) return '\0auth-admin'
    if (source === '\0datos-admin') return source
  },
  load(id) {
    if (id === '\0datos-admin') return `
      export let version = 0; const oyentes = new Set();
      export const suscribir = fn => { oyentes.add(fn); return () => oyentes.delete(fn) };
      export const estado = { proveedores: [{id:'p1',nombre:'Proveedor Uno',destino:'Cuenta bancaria',activo:true,documento:'12345678'},{id:'p3',nombre:'Proveedor Inactivo',destino:'Otro',activo:false}], recibos: [{id:'r1', proveedorId:'p1', estado:'Pendiente',fechaLimite:'2026-12-31',monto:50,empresa:'Proveedor Uno'}], medios: [{id:'m1',alias:'Visa empresa',tipo:'tarjeta',marca:'Visa',ultimos4:'1234',estado:'activo',predeterminado:false}] };
      export const refrescarDatos = async () => { version++; oyentes.forEach(fn => fn()) };
      export const obtenerRecibo = id => estado.recibos.find(r => r.id === id); export const buscarDuplicado = () => null;
      export const operaciones = { guardarProveedor: async d => { if(d.id) Object.assign(estado.proveedores.find(p => p.id===d.id),d); else estado.proveedores.push({...d,id:'p2',activo:true}) }, guardarMedio: async d => Object.assign(estado.medios.find(m => m.id===d.id),d), seleccionarMedio: async id => { estado.medios.forEach(m => m.predeterminado = m.id===id) } };
    `
    if (id === '\0uso-admin') return `import {useSyncExternalStore} from 'react'; import {estado,suscribir,version} from '\0datos-admin'; export function useDatos(){ useSyncExternalStore(suscribir,()=>version); return estado }`
    if (id === '\0auth-admin') return `export const useAuth = () => ({perfil: location.search.includes('gerente') ? 'gerente' : 'asistente'})`
    if (id === '\0entrada-admin') return `
      import React from 'react'; import {createRoot} from 'react-dom/client'; import {MemoryRouter,Routes,Route,Link} from 'react-router-dom'; import '/src/index.css';
      import {ProveedoresPage} from '/src/pages/AdministracionDemoPages.jsx'; import MediosPage from '/src/pages/MediosPage.jsx';
      import ReciboFormPage from '/src/pages/ReciboFormPage.jsx';
      createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter,null,React.createElement(React.Fragment,null,
        React.createElement('nav',null,React.createElement(Link,{to:'/proveedores'},'Proveedores'),React.createElement(Link,{to:'/medios'},'Medios'),React.createElement(Link,{to:'/crear'},'Crear obligación')),
        React.createElement(Routes,null,React.createElement(Route,{path:'/',element:React.createElement(ProveedoresPage)}),React.createElement(Route,{path:'/proveedores',element:React.createElement(ProveedoresPage)}),React.createElement(Route,{path:'/medios',element:React.createElement(MediosPage)}),React.createElement(Route,{path:'/crear',element:React.createElement(ReciboFormPage)})))));
    `
  },
  configureServer(s) { s.middlewares.use((req,res,next) => { if (req.url?.startsWith('/prueba-admin')) { res.setHeader('Content-Type','text/html'); res.end('<div id="root"></div><script type="module" src="/entrada-admin"></script>'); return } next() }) },
}] })
await servidor.listen()
const navegador = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE})
try {
  const page = await navegador.newPage({viewport:{width:390,height:844}})
  const errores = []
  page.on('pageerror', error => errores.push(error.message))
  const url = `http://127.0.0.1:${servidor.httpServer.address().port}/prueba-admin`
  await page.goto(url)
  await page.getByRole('button',{name:'Proveedor Uno'}).click()
  assert.match(await page.locator('[aria-label="Ficha del proveedor"]').innerText(), /50[.,]00/)
  await page.getByRole('button',{name:'Desactivar',exact:true}).click()
  await page.getByRole('button',{name:'Reactivar',exact:true}).waitFor()
  await page.getByRole('button',{name:'Reactivar',exact:true}).click()
  await page.getByRole('button',{name:'Editar',exact:true}).click()
  let dialog = page.getByRole('dialog')
  await dialog.getByLabel('Correo electrónico (opcional)').fill('incorrecto')
  assert.equal(await dialog.getByLabel('Correo electrónico (opcional)').evaluate(el => el.checkValidity()), false)
  await dialog.getByLabel('Correo electrónico (opcional)').fill('nuevo@example.test')
  await dialog.getByLabel('Teléfono (opcional)').fill('987654321')
  await dialog.getByRole('button',{name:'Guardar proveedor'}).click()
  await page.getByText('Proveedor guardado.').waitFor()
  await page.getByRole('button',{name:'Nuevo proveedor'}).click()
  dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nombre o razón social').fill('Proveedor Nuevo')
  await dialog.getByLabel('Documento (DNI o RUC, opcional)').fill('123')
  assert.equal(await dialog.getByLabel('Documento (DNI o RUC, opcional)').evaluate(el => el.checkValidity()), false)
  await dialog.getByLabel('Documento (DNI o RUC, opcional)').fill('12345678')
  await dialog.getByRole('button',{name:'Guardar proveedor'}).click()
  await page.getByRole('button',{name:'Directorio',exact:true}).click()
  await page.getByRole('button',{name:'Proveedor Nuevo'}).waitFor()
  await page.getByRole('link',{name:'Crear obligación'}).click()
  await page.getByRole('radio',{name:'Proveedor',exact:true}).click()
  assert.equal(await page.locator('#proveedor-select option').filter({hasText:'Proveedor Inactivo'}).count(), 0)
  await page.getByRole('link',{name:'Medios',exact:true}).click()
  assert.equal(await page.getByRole('button',{name:'Agregar medio'}).count(),0)
  await page.goto(url+'?gerente')
  await page.getByRole('button',{name:'Proveedor Uno'}).click()
  assert.equal(await page.getByRole('button',{name:'Editar',exact:true}).count(),0)
  await page.getByRole('link',{name:'Medios',exact:true}).click()
  await page.getByRole('button',{name:'Desactivar',exact:true}).click()
  await page.getByRole('button',{name:'Activar',exact:true}).click()
  await page.getByRole('button',{name:'Hacer predeterminado'}).click()
  await page.getByText('Predeterminado').first().waitFor()
  assert.match(await page.locator('body').innerText(), /Activo no significa vinculado ni autorizado/)
  await page.setViewportSize({width:1440,height:900})
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark' })
  await page.getByRole('link',{name:'Proveedores',exact:true}).click()
  await page.getByRole('button',{name:'Proveedor Uno'}).click()
  assert.equal(await page.getByRole('button',{name:'Desactivar',exact:true}).count(),0)
  assert.ok(await page.locator('[aria-label="Ficha del proveedor"]').isVisible())
  assert.deepEqual(errores,[])
  console.log('Navegación móvil, proveedores, roles y medios administrativos: OK')
} finally { await navegador.close(); await servidor.close() }
