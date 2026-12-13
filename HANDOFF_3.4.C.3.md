# HANDOFF 3.4.C.3 — Obligaciones pagadas visibles exclusivamente en PDF

## Rama y base

- Rama: `feat/paid-obligations-report-only` (solo local, sin push).
- Base: `origin/main` @ `b3f8d189f99044f7d02d87513fc9f50363eab12c`.
- No se tocaron `main`, los PR #10/#11, la pasarela de pagos, las notificaciones push ni producción.
- El cambio local previo en `.gitignore` (`.claude`) se conserva sin commitear.

## Defectos identificados

| # | Lugar | Defecto |
|---|-------|---------|
| D1 | `DeudasPage.jsx` | Botón «Ver pagos registrados» (ambos roles) y texto vacío que remitía a él. |
| D2 | `RutasModulos.jsx` + `PagosPage.jsx` | Ruta `/pagos` con listado individual de obligaciones pagadas, accesible por URL directa. |
| D3 | `PrestamoDetallePage.jsx` | Filtro segmentado «Todas / Por pagar / Pagadas» y cuotas pagadas en el cronograma (tabla y lista móvil) con «Importe pagado». |
| D4 | `ReciboDetallePage.jsx` | Detalle individual de una obligación pagada accesible por URL (`/recibos/:id`), con comprobante y «Corregir pago». |
| D5 | `AnaliticaPages.jsx` (`/reportes`, gerente) | La pantalla de reportes listaba individualmente las obligaciones pagadas del periodo y la tabla «Pagos efectuados» con medio, referencia y comprobante. |

Ya estaban bien (sin cambios): listado de Obligaciones (`deudasVisibles` excluye pagadas y futuras), búsqueda y filtros de estado (sin opción «Pagado»), Proveedores (`asociadasA` excluye pagadas), tarjetas de Préstamos (solo agregados), Dashboard (listas solo con pendientes), Panorama (lista de pendientes), avisos y centro de notificaciones, Historial (excluye acciones de pago), formulario de edición (bloquea pagadas). `DeudasDemoPages.jsx` no tiene ruta.

## Correcciones

- `src/data/demoRules.js`: nuevo predicado `esOperativa` (estado ≠ Pagado), que `deudasVisibles` reutiliza.
- `src/pages/DeudasPage.jsx`: sin botón; texto vacío: «Las obligaciones pagadas se detallan en el reporte mensual PDF.»
- `src/RutasModulos.jsx`: `/pagos` y `/pagos/*` redirigen a `/deudas`; se elimina `src/pages/PagosPage.jsx`.
- `src/pages/PrestamoDetallePage.jsx`: sección «Cuotas por pagar», solo con cuotas impagas, sin filtro ni columna de importe pagado. Los indicadores agregados (avance, pagado en cuotas, saldo) se mantienen.
- `src/pages/ReciboDetallePage.jsx`: si la obligación está pagada, se muestra el aviso «Obligación pagada… su detalle figura en el reporte mensual PDF» en lugar del detalle; se retira «Corregir pago» de la interfaz.
- `src/pages/AnaliticaPages.jsx`: Reportes muestra los KPI agregados y solo las obligaciones **pendientes** del periodo; se mantienen «Descargar PDF» y «Envío por correo».
- No se modificaron la base de datos, las RPC, las migraciones, las RLS, `api/` ni el generador PDF.

## Dashboard (sección 4)

- Gráfico de 12 meses y navegación al detalle mensual: sin cambios.
- **Discrepancia documentada (no corregida):** la barra de cada mes suma todas las obligaciones con vencimiento en ese mes (pagadas e impagas), mientras que el detalle visible lista solo las pendientes. La línea «Pagos efectivos S/ X · Saldo actual S/ Y · N obligaciones» ya explica la diferencia. Lo mismo ocurre en Panorama («Total del mes» frente a «Obligaciones pendientes»).
- **Propuesta (pendiente de decisión, sin aplicar):** (a) mantener la semántica y añadir bajo el gráfico «Incluye S/ Z ya pagados; detalle en el reporte PDF», o (b) mostrar barras apiladas pagado/pendiente. Recomiendo (a), porque no altera la semántica del gráfico.

## Reporte PDF (sección 5)

Sin cambios en `api/_lib/reporte.js`, `api/reporte-mensual.js` ni `src/utils/reportePdf.js`. El PDF sigue incluyendo las obligaciones pagadas del periodo. Lo cubren las suites existentes con SMTP simulado:

- Periodo, totales en céntimos, pagos vigentes y confirmados (excluye anulados y pasarela no aprobada): `api/_lib/reporte.test.js`.
- Contenido del PDF (periodo, totales, pagos), paginación y tildes: `api/_lib/reporte.test.js`, `src/utils/reportePdf.test.js`.
- Destinatario configurado y sin destinatario: `reporte.test.js`.
- Programación (día 1 en Lima, ventana de días 1 a 3, cambio de año): `reporte.test.js`, `reporte-mensual.test.js`.
- Prevención de duplicados (`ya_registrado`, reserva perdida): `reporte.test.js`, `reporte-mensual.test.js`.
- No se envió ningún correo real.

## Resultados de pruebas

| Caso | Resultado | Cómo |
|------|-----------|------|
| Deuda impaga del mes actual visible | PASA | unit `demoRules.test.js` |
| Deuda impaga de meses anteriores visible | PASA | unit |
| Pagada del mes actual excluida | PASA | unit |
| Pagada de meses anteriores excluida | PASA | unit |
| «Incluir futuras» no reincorpora pagadas | PASA | unit |
| Cambio de mes y año (dic → ene) | PASA | unit |
| Desaparición tras pago manual | PASA | unit (test existente) + código: el modal regresa al cerrar si queda Pagado |
| Sin botón «Ver pagos registrados» | PASA | revisión de código + build |
| Sin filtros de pagados | PASA | revisión (Obligaciones y Préstamo) |
| Búsquedas sin pagadas | PASA | la búsqueda filtra sobre `deudasVisibles` |
| `/pagos`, `/pagos/*` y `/recibos/:id` pagado bloqueados | PASA | E2E, ambos roles y vistas |
| Proveedores (cada ficha) y préstamos | PASA | E2E |
| Desaparición tras pago manual + KPI actualizados | PASA | E2E (pago sintético local con voucher) |
| Recién pagada tampoco accesible por URL | PASA | E2E |
| Dashboard gerente: 12 barras, detalle mensual sin pagadas | PASA | E2E |
| Reportes: sin pagadas individuales; PDF descargable | PASA | E2E |
| Zona horaria America/Lima | PASA | E2E con `timezoneId` America/Lima + tests de `fechas` y `reporte` |
| Reporte PDF con pagadas | PASA | suites existentes |
| Ambos roles × escritorio (1366×900) y móvil (390×844) | PASA | E2E `e2e/pagadas-solo-pdf.mjs`: **52/52 verificaciones** |

Suites:

- `npm test`: **116/116**.
- `npm run test:db` (PGlite): **59/59**.
- `npm run build`: OK (solo el aviso habitual de chunk > 500 kB).
- `git diff --check`: OK.
- `npm run test:e2e` (navegación existente): aprobado para gerente y asistente.
- `node e2e/pagadas-solo-pdf.mjs` (nuevo): 52/52.

## Entorno de validación

- Supabase local (127.0.0.1:55321) y Vite (127.0.0.1:5173). La prueba bloquea cualquier otro origen.
- La base local ya tenía aplicada la migración `20261211000013`, que proviene de la rama de pagos y no existe en esta rama. Por eso `npm run setup:local` se detiene en `migration up`. **No se revirtió ni reparó** el historial de migraciones. Las cuentas sintéticas y los `.env*` locales se prepararon con los mismos pasos del instalador, omitiendo solo `migration up` (script temporal, ya eliminado). Esta etapa no cambia el esquema.
- Playwright 1.66 espera Chromium 1259, que no está descargado. Se usó el Chromium 1255 instalado mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, variable que la prueba ya admite.
- La prueba E2E registra un pago manual sintético en la base local.

Para repetir:

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE = "$env:LOCALAPPDATA\ms-playwright\chromium-1255\chrome-win64\chrome.exe"; node e2e/pagadas-solo-pdf.mjs
```

## Evidencias visuales

`evidencias/etapa-3.4.C.3/`: obligaciones, URL directa de pagada, préstamo y dashboard para cada rol y vista; reportes (gerente) en escritorio y móvil; listado tras el pago manual (asistente).

## Riesgos residuales

1. **«Corregir pago» ya no es accesible desde la interfaz.** La RPC sigue intacta. Si se necesita corregir pagos, hay que definir un flujo que no muestre la obligación pagada fuera del PDF (decisión de producto).
2. **Comprobantes (vouchers)** solo eran visibles en el detalle o los reportes de pagadas; ahora no se ven en la app (siguen almacenados).
3. **«Descargar PDF» en Reportes:** el gerente puede generar localmente el mismo PDF que llega por correo. Se considera conforme, porque el PDF es el canal permitido; confirmar con el profesor.
4. La discrepancia gráfico/detalle del Dashboard está documentada y no corregida (ver propuesta).
5. La validación se hizo sobre una base local con el esquema de la rama de pagos (migración 13 adicional). Conviene repetir la prueba E2E sobre una base con solo las migraciones de `main`.
6. La prueba no abre el PDF descargado. El contenido de pagadas en el PDF se valida con las suites de `api/_lib/reporte.test.js` y `reportePdf.test.js`.

## Veredicto

**GO técnico condicionado.** Los requisitos están implementados y verificados: unitarias 116/116, BD 59/59, E2E existente aprobado, E2E nuevo 52/52, build y `diff --check` OK. Antes de publicar, el equipo debe aceptar el riesgo 1 («Corregir pago» sin interfaz) y elegir la opción del Dashboard (riesgo 4). Si se acepta, se puede publicar.
