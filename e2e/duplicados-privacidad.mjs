import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright'

const server = await createServer({
  configFile: false,
  server: { host: '127.0.0.1', port: 0 },
  plugins: [{
    name: 'datos-sinteticos',
    enforce: 'pre',
    load(id) {
      if (id === '\0datos-prueba') return `
        const registros = [
          { id: 'paid', tipo: 'Servicio', empresa: 'Empresa Secreta', codigo: 'PAGADO123', fechaLimite: '2026-01-02', monto: 987.65, estado: 'Pagado' },
          { id: 'unpaid', tipo: 'Servicio', empresa: 'Empresa Pendiente', codigo: 'PEND123', fechaLimite: '2026-01-03', monto: 123.45, estado: 'Pendiente', version: 1 },
          { id: 'edit', tipo: 'Servicio', empresa: 'Empresa Editable', codigo: 'EDIT123', fechaLimite: '2026-01-03', monto: 50, estado: 'Pendiente', version: 1 }
        ];
        export const obtenerRecibo = id => registros.find(r => r.id === id) ?? null;
        export const buscarDuplicado = ({codigo}, ignorarId) => registros.find(r => r.id !== ignorarId && !r.prestamoId && r.codigo.replaceAll(' ', '').toLowerCase() === codigo.replaceAll(' ', '').toLowerCase()) ?? null;
        export const operaciones = { crear: async d => { window.guardado = ['crear', d] }, editar: async (id, version, d) => { window.guardado = ['editar', id, d] } };
        export const refrescarDatos = async () => {};
        export const datos = registros;
      `
      if (id === '\0use-datos-prueba') return `import { datos } from '\0datos-prueba'; export const useDatos = () => ({ recibos: datos, proveedores: [] })`
      if (id === '\0entrada-prueba') return `
        import React from 'react'; import { createRoot } from 'react-dom/client';
        import { MemoryRouter, Routes, Route } from 'react-router-dom';
        import ReciboFormPage from '/src/pages/ReciboFormPage.jsx';
        createRoot(document.getElementById('root')).render(React.createElement(MemoryRouter, { initialEntries: [location.search.includes('editar') ? '/editar/edit' : '/crear'] }, React.createElement(Routes, null,
          React.createElement(Route, { path: '/crear', element: React.createElement(ReciboFormPage) }),
          React.createElement(Route, { path: '/editar/:id', element: React.createElement(ReciboFormPage) }),
          React.createElement(Route, { path: '*', element: React.createElement('p', null, 'Guardado') }))));
      `
    },
    configureServer(s) {
      s.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/prueba')) { res.setHeader('Content-Type', 'text/html'); res.end('<div id="root"></div><script type="module" src="/entrada-prueba"></script>'); return }
        next()
      })
    },
    resolveId: { handler(source, importer) {
      if (source === '/entrada-prueba') return '\0entrada-prueba'
      if (importer?.endsWith('ReciboFormPage.jsx') && source === '../data/datosReales') return '\0datos-prueba'
      if (importer?.endsWith('ReciboFormPage.jsx') && source === '../data/useDatos') return '\0use-datos-prueba'
      if (source === '\0datos-prueba') return source
    } },
  }],
})

await server.listen()
const url = `http://127.0.0.1:${server.httpServer.address().port}/prueba`
const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE })
try {
  const page = await browser.newPage()
  await page.goto(url)
  const busquedas = await page.evaluate(async () => {
    const { obtenerEstado, buscarDuplicado } = await import('/src/data/datosReales.js')
    obtenerEstado().recibos.push(
      { id: 'p', codigo: 'PAGADO123', estado: 'Pagado' },
      { id: 'u', codigo: 'PEND123', estado: 'Pendiente' },
    )
    return [buscarDuplicado({ codigo: 'pagado 123' })?.id, buscarDuplicado({ codigo: 'pend123' })?.id,
      buscarDuplicado({ codigo: 'NUEVO123' }), buscarDuplicado({ codigo: 'PEND123' }, 'u')]
  })
  assert.deepEqual(busquedas, ['p', 'u', null, null])
  async function formulario(editando, codigo) {
    await page.goto(url + (editando ? '?editar' : ''))
    if (!editando) { await page.locator('#f-empresa').fill('Empresa Nueva'); await page.locator('#f-monto').fill('10') }
    await page.locator('#f-codigo').fill(codigo)
    await page.locator('form').evaluate(form => form.requestSubmit())
  }
  for (const editando of [false, true]) {
    await formulario(editando, 'PAGADO123')
    const dialog = page.getByRole('dialog')
    await dialog.waitFor({ timeout: 3000 }).catch(async error => { console.error(await page.locator('body').innerText()); throw error })
    const contenido = await dialog.innerText()
    assert.match(contenido, /El código ingresado ya está registrado/)
    assert.doesNotMatch(contenido, /Empresa Secreta|PAGADO123|02\/01\/2026|987[.,]65|Pagado|Fecha límite|Monto/i)
    assert.equal(await dialog.locator('a').count(), 0)
    await formulario(editando, 'PEND123')
    await page.getByRole('dialog').waitFor()
    assert.match(await page.getByRole('dialog').innerText(), /Empresa Pendiente/)
    assert.match(await page.getByRole('dialog').innerText(), /PEND123/)
    assert.equal(await page.evaluate(() => window.guardado), undefined)
    await formulario(editando, editando ? 'EDIT123' : 'NUEVO123')
    await page.getByText('Guardado', { exact: true }).waitFor()
    assert.equal((await page.evaluate(() => window.guardado))[0], editando ? 'editar' : 'crear')
    if (editando) {
      await formulario(true, 'NUEVO123')
      await page.getByText('Guardado', { exact: true }).waitFor()
      assert.equal((await page.evaluate(() => window.guardado))[2].codigo, 'NUEVO123')
    }
  }
  console.log('Duplicados pagados e impagos y guardado: creación y edición OK')
} finally {
  await browser.close()
  await server.close()
}
