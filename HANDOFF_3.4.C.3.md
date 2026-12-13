# HANDOFF 3.4.C.3 — Obligaciones pagadas visibles exclusivamente en PDF

## Corrección P2 del PR #13

- La detección de códigos duplicados sigue incluyendo obligaciones pagadas e impagas. Para una pagada, el formulario muestra únicamente «El código ingresado ya está registrado» y el botón para cerrar; las impagas conservan el aviso con sus datos.
- `e2e/duplicados-privacidad.mjs`: prueba en Chromium con datos sintéticos, creación y edición, duplicados pagados e impagos, código nuevo y ausencia de datos individuales y enlaces de pagadas. También comprueba la búsqueda real, normalización y exclusión del ID editado. Las operaciones de guardado están simuladas; no modifica bases de datos.
- Validación: prueba focalizada OK; `npm test` 120/120; `npm run build` OK (aviso previo de chunk > 500 kB); `git diff --check` OK. No se ejecutaron por separado las suites de base de datos, PDF ni SMTP; `npm test` incluye sus pruebas unitarias existentes.

Incluye la etapa **3.4.C.3.B** (validación final y cierre).

## Rama y base

- Rama: `feat/paid-obligations-report-only` (solo local, sin push).
- Base: `origin/main` @ `b3f8d189f99044f7d02d87513fc9f50363eab12c`.
- No se tocaron `main`, los PR #10/#11, la pasarela de pagos, las notificaciones push ni producción.
- El cambio local previo en `.gitignore` (`.claude`) se conserva sin commitear.

### Commits

| SHA | Etapa | Contenido |
|-----|-------|-----------|
| `90c1577` | 3.4.C.3 | Pagadas solo en el PDF (botón, `/pagos`, préstamo, detalle por URL, Reportes) |
| `e57f102` | 3.4.C.3 | Handoff inicial |
| `b19fc0a` | 3.4.C.3 | E2E `e2e/pagadas-solo-pdf.mjs` y evidencias |
| `e70d343` | 3.4.C.3.B | Barras apiladas pagado/pendiente en el Dashboard y pruebas unitarias |
| (este commit) | 3.4.C.3.B | Contraste en modo oscuro, E2E ampliado, validación del PDF, evidencias y este handoff |

## Decisiones de producto aceptadas (3.4.C.3.B)

- Se retira **«Corregir pago»** de la interfaz. La RPC `corregir_pago` y sus controles se conservan sin cambios; se ejercitó en la validación del PDF.
- Los **vouchers** de obligaciones pagadas no están disponibles desde los módulos operativos. Los archivos (bucket `vouchers`) y sus referencias (`pagos.comprobante_path` y `comprobante_hash`) se conservan.
- Se mantienen la **descarga del PDF** y su **envío mensual por correo**.
- Ninguna obligación pagada se muestra individualmente fuera del PDF.

## Defectos identificados (3.4.C.3)

| # | Lugar | Defecto |
|---|-------|---------|
| D1 | `DeudasPage.jsx` | Botón «Ver pagos registrados» (ambos roles) y texto vacío que remitía a él. |
| D2 | `RutasModulos.jsx` + `PagosPage.jsx` | Ruta `/pagos` con listado individual de obligaciones pagadas, accesible por URL directa. |
| D3 | `PrestamoDetallePage.jsx` | Filtro «Todas / Por pagar / Pagadas» y cuotas pagadas en el cronograma, con «Importe pagado». |
| D4 | `ReciboDetallePage.jsx` | Detalle individual de una pagada accesible por URL, con comprobante y «Corregir pago». |
| D5 | `AnaliticaPages.jsx` (`/reportes`) | Listado individual de pagadas y tabla «Pagos efectuados» en pantalla. |
| D6 | `DashboardPage.jsx` (3.4.C.3.B) | La barra mensual sumaba pagadas y pendientes sin distinguirlas, mientras el detalle listaba solo pendientes. La línea «Pagos efectivos» mezclaba la fecha de pago con el vencimiento. |

Ya estaban bien: listado de Obligaciones, búsqueda y filtros de estado, Proveedores, tarjetas de Préstamos, Panorama (lista de pendientes), avisos, Historial y el formulario de edición.

## Correcciones

**3.4.C.3**

- `src/data/demoRules.js`: predicado `esOperativa` (estado ≠ Pagado), que `deudasVisibles` reutiliza.
- `src/pages/DeudasPage.jsx`: sin botón; texto vacío remite al reporte PDF.
- `src/RutasModulos.jsx`: `/pagos` y `/pagos/*` redirigen a `/deudas`; se elimina `src/pages/PagosPage.jsx`.
- `src/pages/PrestamoDetallePage.jsx`: solo «Cuotas por pagar», sin filtro ni columna de importe pagado.
- `src/pages/ReciboDetallePage.jsx`: una pagada muestra el aviso «Obligación pagada»; sin «Corregir pago».
- `src/pages/AnaliticaPages.jsx`: Reportes muestra solo KPI agregados y pendientes; se mantienen PDF y correo.

**3.4.C.3.B: Dashboard con barras apiladas**

- `src/data/dashboard.js`: nueva función `composicionMes(recibos, mes)`. Toma **el mismo conjunto** de obligaciones con vencimiento en el mes y lo divide en `pagado` (estado Pagado) y `pendiente` (el resto). Usa el **importe original**, no el monto del pago efectivo ni su fecha, y calcula en céntimos, así que `total = pagado + pendiente` exactamente. `resumenDashboard` la usa para los 12 meses; la agrupación por vencimiento no cambia.
- `src/pages/DashboardPage.jsx`: cada barra se apila (pagado abajo, en verde; pendiente arriba, en azul) y tiene leyenda. Al seleccionar un mes se muestran el **total del mes**, el **pagado agregado** y el **pendiente agregado**, y el detalle individual solo de **pendientes**, con el texto «El detalle de las obligaciones pagadas está disponible en el reporte mensual PDF». La etiqueta accesible de cada barra incluye total, pagado y pendiente. Se retiró «Pagos efectivos», que mezclaba pagos por fecha efectiva con obligaciones por vencimiento.
- `src/index.css`: estilos de la pila, la leyenda y el desglose, con tokens existentes (`--color-pag-dot`, `--color-brand`, `--pc-*`) para los modos claro y oscuro. La altura, la navegación de 12 meses, el selector y el diseño general no cambian.
- No se modificaron la base de datos, las RPC, las migraciones, las RLS, `api/` ni el generador PDF.

## Validación sobre una instancia independiente (3.4.C.3.B)

- **Instancia compartida intacta:** `sistemapagos_castillo` (puertos 5532x, con la migración `20261211000013`) no se reparó, revirtió, reinició ni detuvo; sigue en ejecución. Su historial de migraciones se comprobó sin cambios.
- **Instancia aislada:** `git worktree` temporal (HEAD detached en `e70d343`) con `project_id` `sistemapagos_castillo_aislada` y puertos **5662x**. Los puertos 5542x estaban dentro de un rango reservado por Windows (Hyper-V: 55336–55435). En ese worktree solo se sustituyeron los puertos en `supabase/config.jsonc` y en las constantes de los scripts locales; no se cambió ninguna lógica.
- **`npm run setup:local` completo, sin omitir `migration up`:** primera ejecución OK y segunda ejecución OK (es reproducible e idempotente).
- **Migraciones de la aislada:** exactamente `20261210000001` … `20261210000012`, las 12 de esta rama y de `main`.
- Datos y cuentas sintéticas: los crea el propio instalador (`cargar_prototipo.local.mjs`). Destinatario de reportes: `reportes-aislada@example.test` (dominio reservado).
- Al terminar se detuvo la instancia aislada (`supabase stop`, conserva sus volúmenes) y el worktree temporal se retiró.

Para reproducirla:

```powershell
git worktree add --detach ..\aislada HEAD
```

En `..\aislada`, cambiar `"project_id"` a `sistemapagos_castillo_aislada` y `5532x`→`5662x` en `supabase/config.jsonc`, y `55321/55322`→`56621/56622` en `supabase/**/*.mjs` y `e2e/*.mjs`. Enlazar o instalar `node_modules` y ejecutar `npm run setup:local`, `npm run dev` y las pruebas.

## Validación del PDF (3.4.C.3.B)

Script `e2e/reporte-pdf.local.mjs`, ejecutado contra la instancia aislada con `MES=2024-07`. Crea un escenario sintético conocido mediante las RPC reales, como asistente:

| Obligación | Vence | Importe | Pago | Debe figurar en «Pagos efectuados» de julio |
|-----------|-------|---------|------|---------------------------------------------|
| Luz Sintética SAC | 05/07 | 100.10 | 10/07 · Visa | Sí |
| Agua Ñandú EIRL | 25/07 | 250.00 | 20/07 · Transferencia | Sí |
| Internet Pendiente SA | 27/07 | 75.25 | — | No (pendiente) |
| Gas Corregido SRL | 12/07 | 40.00 | 15/07 · Efectivo, **anulado** por `corregir_pago` → 03/08 · Mastercard | No |
| Teléfono Mes Anterior SAC | 28/06 | 60.00 | 02/07 · Yape | Sí (pago por fecha efectiva) |

Envío con `REPORTE_SMTP=simulado` (no contacta ningún servidor; guarda el adjunto) y lectura del **contenido real** del PDF (texto extraído de sus operadores, decodificando WinAnsi):

- **Periodo:** «Julio de 2024». PASA.
- **Pagadas:** las 3 pagadas del periodo, con importes 100.10, 250.00 y 60.00, fechas 10/07, 20/07 y 02/07, y medios Visa, Transferencia y Yape. PASA.
- **Totales:** pagos efectivos S/ 410.10, obligaciones S/ 465.35 y saldo pendiente S/ 75.25, coincidentes con el escenario. PASA.
- **Pago anulado excluido:** no aparecen «Efectivo», «15/07/2024», «03/08/2024» ni «Mastercard». El pago anulado se conserva en la base (`anulado_en` no nulo, sin borrado). PASA.
- **Legibilidad:** tildes y Ñ correctas; pie «Página 1 de 1»; `%PDF-…%%EOF` válido. PASA. La paginación de tablas largas la cubre `reportePdf.test.js`.
- **Envío simulado:** estado `enviado`, destinatario enmascarado `re***@example.test`, 3 pagos y total 410.10. PASA.
- **Duplicados:** repetir la misma solicitud manual no reenvía; el segundo envío automático del mismo mes queda `omitido`; en `reportes_enviados` hay un solo `enviado` manual. PASA.
- **Límite de frecuencia:** un tercer intento extra en otro mes devolvió `limite_envios`, el control anti-abuso del servidor. Se observó y no se forzó.
- Copia del PDF real: `evidencias/etapa-3.4.C.3/reporte-pagos-castillo-2024-07.pdf`.
- Programación del día 1 en Lima, ventana de días 1 a 3 y cambio de año: cubiertos por `api/_lib/reporte.test.js` y `api/reporte-mensual.test.js`.
- No se envió ningún correo real.

## Resultados de pruebas

| Caso | Resultado | Cómo |
|------|-----------|------|
| Impaga del mes actual visible / de meses anteriores visible | PASA | unit + E2E |
| Pagada del mes actual / de meses anteriores excluida | PASA | unit + E2E |
| «Incluir futuras» no reincorpora pagadas | PASA | unit + E2E |
| Sin botón «Ver pagos registrados» ni filtros de pagadas | PASA | E2E |
| Búsquedas (código y empresa) sin pagadas | PASA | E2E |
| `/pagos`, `/pagos/*` y `/recibos/:id` pagado bloqueados | PASA | E2E |
| Desaparición tras pago manual + KPI actualizados; recién pagada no accesible | PASA | E2E |
| Proveedores (cada ficha) y cuotas de préstamo | PASA | E2E |
| Barras apiladas: segmentos = datos (12 meses, cálculo independiente en céntimos) | PASA | E2E |
| Mes seleccionado: total, pagado y pendiente agregados; nota PDF; detalle = pendientes del mes | PASA | E2E |
| Mes sin obligaciones | PASA | unit `dashboard.test.js` |
| Mes completamente pagado (usa importe original, no el pago efectivo ni su fecha) | PASA | unit |
| Mes mixto; suma exacta en céntimos; pagado en el mes con vencimiento anterior no cuenta | PASA | unit |
| Cambio de año (dic → ene) en las barras | PASA | unit |
| Dashboard en escritorio y móvil, modo claro y oscuro | PASA | E2E + capturas |
| Reportes sin pagadas individuales; PDF descargable | PASA | E2E |
| PDF real con datos conocidos + SMTP simulado + duplicados | PASA | `e2e/reporte-pdf.local.mjs` |
| Zona horaria America/Lima | PASA | E2E con `timezoneId` + suites `fechas` y `reporte` |
| Ambos roles × escritorio (1366×900) y móvil (390×844) | PASA | `e2e/pagadas-solo-pdf.mjs`: **58/58** (las 52 previas + 6 del Dashboard) |

Suites finales (en el repositorio, tras los cambios):

- `npm test`: **120/120** (116 + 4 nuevas de barras apiladas).
- `npm run test:db` (PGlite): **59/59**. Un primer intento dio 11 fallos por falta de memoria (`WebAssembly.Memory(): could not allocate memory`, `PGlite failed to initialize`) mientras corrían dos stacks de Supabase; tras detener la instancia aislada, todo pasó sin cambios de código.
- `npm run build`: OK (solo el aviso habitual de chunk > 500 kB).
- `git diff --check`: OK.
- Instancia aislada: `e2e/navegacion.mjs` aprobado para ambos roles; `e2e/pagadas-solo-pdf.mjs` 58/58.

Ajustes de prueba durante la validación:

- La prueba E2E genera ahora un **comprobante sintético único** por ejecución. Reutilizar la misma imagen hacía que el servidor rechazara el pago por el índice único `pagos_hash_vigente_idx` (`comprobante_repetido`), lo cual es correcto.
- En modo oscuro, los importes del desglose usan `--pc-text`, porque el primer render tenía poco contraste. La captura oscura espera a que termine la transición de tema (0.35 s).

Entorno: Playwright 1.66 espera Chromium 1259, que no está descargado; se usó el Chromium 1255 instalado mediante `PLAYWRIGHT_CHROMIUM_EXECUTABLE`, que las pruebas ya admiten.

```powershell
$env:PLAYWRIGHT_CHROMIUM_EXECUTABLE = "$env:LOCALAPPDATA\ms-playwright\chromium-1255\chrome-win64\chrome.exe"; node e2e/pagadas-solo-pdf.mjs
```

## Evidencias visuales

`evidencias/etapa-3.4.C.3/` (generadas sobre la instancia aislada):

- Ambos roles, escritorio y móvil: `*-obligaciones.png`, `*-url-directa-pagada.png`, `*-prestamo.png`, `*-dashboard.png`.
- Gerente: `gerente-{escritorio,movil}-dashboard-oscuro.png` (barras apiladas en modo oscuro) y `gerente-{escritorio,movil}-reportes.png`.
- Asistente: `asistente-escritorio-tras-pago.png`.
- PDF real: `reporte-pagos-castillo-2024-07.pdf`.

## Riesgos residuales

1. En la captura móvil a página completa, la barra de navegación inferior (fija) se superpone al gráfico. Es un efecto de la captura `fullPage`; en uso real la barra queda al pie de la pantalla. Es el comportamiento previo y no cambió.
2. **Panorama** (`/estadisticas`) conserva su gráfico de barras simples por vencimiento; esta etapa apiló solo el del Dashboard, como se pidió. Su lista ya muestra solo pendientes.
3. La instancia aislada exige sustituir puertos y `project_id` en un worktree, porque los scripts locales solo aceptan 55321 por seguridad. No se cambió esa restricción en la rama.
4. Los datos sintéticos de la validación quedan en el volumen de la instancia aislada (detenida). No afectan a la compartida ni a producción.

## Veredicto

**GO** para publicar la rama `feat/paid-obligations-report-only`, sujeto a la autorización explícita del equipo. Las decisiones de producto están aceptadas y aplicadas, el Dashboard tiene barras apiladas exactas, y la validación pasó en una instancia aislada con solo las migraciones de la rama (setup reproducible con `migration up`). Resultados: PDF real verificado, unitarias 120/120, BD 59/59, E2E 58/58 + navegación, build y `diff --check` OK. No se ha hecho push, merge ni despliegue.
