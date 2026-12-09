# Informe de traspaso · Pagos Castillo · Etapa 2.1.B

Fecha: 9 de diciembre de 2026. Rama de trabajo: `feat/frontend-polish`. Este documento describe el estado real del repositorio en ese momento y está pensado para que Codex continúe sin repetir exploraciones, implementaciones ni pruebas.

Alcance del trabajo de esta sesión: fase 2.1.A (sistema de diseño, aprobada) y fase 2.1.B (módulos, aprobada por el usuario en la sesión). El trabajo está en el commit `b708465` de `feat/frontend-polish`, publicado en `sebastian-yengle08/sistemapagos_castillo`. No se hizo merge ni se abrió PR. La fase 2.1.C no se inició.

---

## 1. Estado del repositorio

| Concepto | Valor verificado |
| --- | --- |
| Rama actual | `feat/frontend-polish` |
| Commit base (desde el que se empezó) | `abd8f12` · `feat: visual index` (confirmado en el `git status` inicial y en `git log`) |
| Último commit disponible | `abd8f12`. **No hay commits nuevos en esta rama.** |
| Rama remota configurada (upstream) | `origin/feat/frontend-redesign`. Se mantuvo así por decisión del usuario. **Un `git push` sin refspec iría a esa rama: no usarlo.** |
| Referencia local de `origin/feat/frontend-redesign` | `abd8f12`. No se hizo `git fetch`, así que no está confirmada contra el remoto actual. |
| `main` local | `7ad2da3`. `origin/main` está en `717ac29`. La rama local de `main` está detrás y no se tocó. |
| Ancestro común con `main` | `7ad2da3` |
| Último commit publicado | `b708465` · `feat: centro de notificaciones y rediseño de módulos (etapa 2.1.A y 2.1.B)`. Es un solo commit encima de `abd8f12`. Sustituye a `096e7f5`, que se publicó antes y se reemplazó para quitar un trailer de coautoría que no se quería. |
| Estado del push | **Publicado.** `origin/feat/frontend-polish` del repositorio `sebastian-yengle08/sistemapagos_castillo` está en `b708465` (comprobado con `gh api`). Se subió con refspec explícito. |
| Upstream local | `feat/frontend-polish` sigue configurado con upstream `origin/feat/frontend-redesign` (decisión del usuario). Por eso `git status` muestra "ahead 1" respecto a redesign. Un `git push` sin refspec iría a redesign: usar siempre `git push origin feat/frontend-polish:refs/heads/feat/frontend-polish`. |
| Pull Request | **No existe.** `gh pr list` del repositorio original devolvió vacío. Está pendiente crearlo (base sugerida: `main`, o la que decida el equipo). |
| Remoto `feat/frontend-redesign` | `abd8f12`, sin cambios durante la sesión. |
| Eliminados | Ninguno. |

### Archivos modificados (tracked, `M`, 21)

`.gitignore` (**cambio previo del usuario, no mío**: añade `.claude`), `docs/redesign/ESTADO_ACTUAL.md`, `docs/redesign/INDICE_VISUAL.md`, `docs/redesign/PROMPT_MAESTRO.md`, `package.json`, `package-lock.json`, `src/components/Layout.jsx`, `src/components/ReciboFila.jsx`, `src/components/ui.jsx`, `src/index.css`, `src/main.jsx`, `src/pages/AdministracionDemoPages.jsx`, `src/pages/AvisosPage.jsx`, `src/pages/CalendarioPage.jsx`, `src/pages/ConfiguracionDemoPage.jsx`, `src/pages/DashboardPage.jsx`, `src/pages/DeudasDemoPages.jsx`, `src/pages/PrestamoDetallePage.jsx`, `src/pages/PrestamosPage.jsx`, `src/pages/operaciones.css`, `src/utils/prestamos.js`.

Total de `git diff --stat`: 21 archivos, 2163 inserciones y 767 eliminaciones.

### Archivos nuevos sin seguimiento (`??`)

- `src/components/CentroNotificaciones.jsx` (campana, panel de escritorio y hoja móvil).
- `src/components/AnilloProgreso.jsx` (anillo de progreso de préstamos).
- `docs/redesign/evidencias/etapa-2-1a/` (10 JPG de la fase 2.1.A, de la sesión anterior).
- `docs/redesign/evidencias/etapa-2-1b/` (13 PNG y 2 WEBM de esta fase).

### Cambios locales pendientes de commit

Todo lo anterior. Antes de hacer commit conviene revisar tres puntos:

1. **Cambios externos a esta sesión.** El entorno notificó que `src/pages/CalendarioPage.jsx`, `src/pages/DeudasDemoPages.jsx` y `src/pages/operaciones.css` cambiaron en disco durante la sesión. No se sabe quién los cambió (el usuario u otro proceso). Los cambios se aceptaron como estado actual y el build y las pruebas se repitieron después, pero **no se revisó el diff de esa modificación externa**. Hay que revisarlo antes del commit.
2. **`.gitignore`** contiene `.claude`. No lo añadió esta sesión; decidir si se incluye.
3. **Dependencias nuevas**: `@fontsource-variable/manrope` (^5.3.2) e `@fontsource-variable/inter` (^5.3.1) en `package.json` y `package-lock.json`. Las fuentes se sirven localmente.

### Posibles conflictos de integración

`feat/frontend-polish` parte del mismo commit que `feat/frontend-redesign` (`abd8f12`). Si Codex trabaja sobre el redesign, los conflictos más probables están en:

- `src/index.css`, `src/pages/operaciones.css` y `src/components/ui.jsx` (tokens, componentes y clases compartidas; los cambios son amplios).
- `src/components/Layout.jsx` (menús, barra móvil y campana).
- `src/pages/CalendarioPage.jsx`, `DeudasDemoPages.jsx`, `PrestamosPage.jsx`, `PrestamoDetallePage.jsx`, `AdministracionDemoPages.jsx` (Proveedores), `ConfiguracionDemoPage.jsx`, `AvisosPage.jsx`, `DashboardPage.jsx`.
- `src/main.jsx`, `package.json` y `package-lock.json`.
- Documentación: `PROMPT_MAESTRO.md`, `ESTADO_ACTUAL.md`, `INDICE_VISUAL.md`.

No se pudo determinar qué cambios tiene Codex en el redesign porque no se hizo fetch.

---

## 2. Resumen de implementación

### Por qué se hizo

La fase 2.1.A (tokens, fuentes locales, escala tipográfica, componentes compartidos y animaciones CSS) se aplicó primero a Dashboard, Obligaciones y Calendario. La fase 2.1.B cubre el centro de notificaciones, el Calendario, Préstamos, Proveedores y Configuración, con las correcciones menores pedidas por el usuario.

### Qué problemas resuelve

- Avisos era redundante con la campana y con Obligaciones: se eliminó del menú lateral y de «Más», y la campana ahora muestra el mismo contenido con un panel o una hoja.
- Préstamos no mostraba con claridad el saldo, el pagado, la mora registrada ni el cronograma completo.
- El Calendario cortaba nombres de empresas y no distinguía bien hoy, selección y días con obligaciones.
- Proveedores no permitía alternar bien entre directorio y ficha en móvil.
- Configuración mezclaba secciones sin jerarquía.
- La barra inferior móvil podía tapar el último elemento de las listas.

### Clasificación del estado

| Estado | Elementos |
| --- | --- |
| **Completado y verificado** (build, pruebas, navegador headless, con evidencia) | Centro de notificaciones (escritorio, móvil y vista completa), insignia sin duplicados ni pagadas, quitar Avisos del menú, sincronización del tema en Configuración, Préstamos (indicadores contra datos y cronograma), Proveedores (navegación móvil), Calendario en 1280, 1440, 390 px, dos roles y dos temas, barrido de 240 cargas sin desbordamientos, movimiento reducido emulado, barra inferior sin tapar la última fila. |
| **Implementado, verificado parcialmente** | Calendario en tableta (768 px) y oscuro: se comprobó en el barrido, pero no hay captura específica en 2.1.B. Cambio de mes animado: se vio en la grabación, no hay medición. Registro de pago: solo se probó la función del store en el perfil aislado, no el modal `RegistrarPagoModal`. |
| **Pendiente** | Revisión visual de Medios de pago, Reportes, Panorama, Historial y formularios (no se rediseñaron). Pruebas unitarias de `indicadoresPrestamo`, `estadoPrestamo` y de la lógica de `agruparAvisos` en el panel. Accesibilidad formal (contraste medido). Dependencia de la lógica financiera (ver sección 8). |
| **Simulado** | Avisos son avisos internos calculados con los datos locales. No hay notificaciones push ni estado de lectura. Configuración de «Avisos de vencimiento» y horario se guardan localmente pero no envían nada; el panel lo dice. Vista previa de avisos simulada. Reportes: correo simulado (ya era así). Medios de pago: ficticios (ya era así). |
| **Bloqueado** | Nada bloqueado en lo implementado. La revisión de la lógica financiera de préstamos está explícitamente asignada a Codex. |

---

## 3. Estado por módulo

Leyenda: "No modificado" significa que el archivo no cambió. Puede verse afectado por estilos o componentes compartidos.

| Módulo | Cambios realizados | Estado funcional | Estado visual | Pruebas realizadas | Pendientes |
| --- | --- | --- | --- | --- | --- |
| **Inicio / Dashboard** (`DashboardPage.jsx`) | Encabezado con `EncabezadoPagina` (antetítulo conservado), botón de asistente con `claseBoton`. Composición no cambiada, por decisión del usuario. | Sin cambios funcionales. | Aprobado en 2.1.A. | Barrido (240 cargas), coherencia de enlaces y totales (pendiente S/ 8,200.30, 7 vencidas). | Ninguno. |
| **Obligaciones** (`DeudasDemoPages.jsx`, `DeudasPage`) | Rediseño 2.1.A; en 2.1.B se quitó el antetítulo, se acortaron las opciones de filtro («Estado: todos», «Categoría: todas») y los filtros móviles pasaron a dos columnas. | Sin cambios funcionales. Filtros y búsqueda conservados. | Coherente con el resto. Móvil compacto. | Barrido; última fila sobre la barra inferior (44 px de margen); coherencia de enlaces (12 enlaces). | Revisar la columna de estados en tableta. |
| **Calendario** (`CalendarioPage.jsx`) | Encabezado con navegación mensual y «Hoy» deshabilitado en el mes actual; indicadores; cuadrícula con etiquetas de dos líneas, barra de estado, conteo por día, días pasados atenuados, hoy y selección; navegación animada según sentido; clic repetido deselecciona; panel del día desde 1440 px; agenda con filtro; hoja móvil y diálogo entre 768 y 1439 px. Se quitó el antetítulo. | Lógica sin cambios: rango de meses, conteos solo de cantidades, pagadas excluidas. | Revisado en 1280 y 1440 px, claro. Oscuro sin captura en 2.1.B. | Barrido; coherencia de 7 enlaces con importes y estado; captura `calendario-escritorio-dia.png`; video de escritorio. | Captura de tableta y oscuro; nombres muy largos en 1440 px pueden partirse dentro de la palabra (ver sección 8). |
| **Notificaciones / campana** (`CentroNotificaciones.jsx`, `Layout.jsx`, `AvisosPage.jsx`) | Campana como botón con `aria-expanded` e insignia. Panel de escritorio (392 px, anclado, cierra con Escape, clic fuera o navegación). Hoja móvil de hasta 70 % de altura. Grupos Vencidas, Vence hoy y Próximos 3 días, con «Ver N más», estado vacío y «Ver todas». `/avisos` como vista completa restilizada. Avisos quitado del menú y de «Más»; barra móvil con rutas explícitas. | Insignia igual a las obligaciones de los tres grupos, sin duplicados ni pagadas; al pagar una obligación baja el contador (10 → 9) y desaparece del panel. | Revisado en escritorio y móvil, claro. | Barrido: Avisos ausente del menú en todas las cargas. Prueba de reactividad en perfil aislado. Capturas `notificaciones-*.png` y video. | Sin pruebas unitarias del panel. Revisar la hoja en tableta. |
| **Préstamos — lista** (`PrestamosPage.jsx`) | Encabezado, cuatro indicadores globales (saldo pendiente de cuotas, pagado en cuotas, total programado, cuotas vencidas), tarjetas con anillo, estado, próxima cuota. Usa `indicadoresPrestamo` y `estadoPrestamo` de `utils/prestamos.js`. | Sin cambios de lógica. Solo lectura de `resumenPrestamo`. | Revisado en escritorio, claro. | Indicadores contra datos del store: coinciden (S/ 6,450.00, S/ 12,900.00). Barrido. | Revisar móvil de la lista y oscuro en captura propia. Pruebas unitarias de los indicadores. |
| **Préstamos — detalle** (`PrestamoDetallePage.jsx`) | Resumen con anillo, cuatro cifras, nota de mora registrada aparte, cronograma completo con filtro (Todas, Por pagar, Pagadas), tabla en escritorio y lista en móvil, marca de próxima o atrasada. | Sin cambios en fórmulas. La mora se muestra y no se suma al saldo. | Revisado en escritorio claro y oscuro, móvil cronograma. | Cronograma: 6 filas, mora S/ 4.59 coincide con los pagos. Barrido. Capturas `prestamo-*.png`. | Ver sección 8 (lógica financiera). No se usa «amortización del capital». |
| **Préstamos — formulario** (`PrestamoFormPage.jsx`) | **No modificado.** | Sin cambios. | Hereda tokens y componentes; no se revisó visualmente en 2.1.B. | Solo carga en el barrido. | Revisión visual y de formulario. |
| **Proveedores** (`AdministracionDemoPages.jsx`, `ProveedoresPage`) | Directorio con búsqueda, iniciales, documento y medio, pendientes por proveedor (en rojo si hay vencidas), estado vacío con limpieza de búsqueda. Ficha con pendiente, cantidad, vencidas, medio de recepción y obligaciones. En pantallas menores de 1024 px se alterna directorio y ficha con «Directorio». Mensaje de guardado con icono. | Mismos criterios de asociación (por ID o, en datos antiguos, por nombre). Gerente solo consulta; asistente crea y edita. | Revisado en escritorio y móvil, claro. | Barrido en ambos roles; navegación móvil; captura `proveedores-*.png` y video móvil. | Revisar el modal de alta/edición con el nuevo estilo. |
| **Configuración** (`ConfiguracionDemoPage.jsx`) | Menú agrupado (Cuenta, Preferencias, Administración para gerente); cabeceras por sección; filas de ajuste; tarjetas de tema con vista previa sincronizadas con el encabezado; interruptor de avisos deshabilitado para asistente; aviso de que el envío no está implementado; vista previa simulada; restablecer demo con confirmación. | Sin cambios de permisos. El interruptor de avisos sigue siendo solo para gerente. | Revisado en escritorio oscuro y móvil. | Sincronización del tema con la cabecera: verificada (`pc.theme` y `data-theme` cambian). Barrido. Capturas `configuracion-*.png`. | Revisar «Restablecer» (usa `window.confirm`, igual que antes). |
| **Medios de pago** (`MetodosPage`) | **No rediseñado.** Hereda `Ventana` (ahora con animación de salida) y `Boton`. | Sin cambios funcionales. | Sin revisión visual en 2.1.B. | Carga en barrido (gerente), 1440 y 390 px. | Rediseño y revisión del drawer (pendiente de la lista original). |
| **Reportes** (`ReportesPage`) | **No rediseñado.** | Sin cambios. PDF y correo simulado sin cambios. | Sin revisión visual. | Carga en barrido, 1440 y 390 px. | Ver lista de pendientes de Codex (P1). |
| **Panorama** (`EstadisticasPage`) | **No rediseñado.** | Sin cambios. | Sin revisión visual. | Carga en barrido. | Revisar animación final y contraste oscuro. |
| **Historial** (`HistorialPage`) | **No modificado.** | Sin cambios. | Sin revisión. | Carga en barrido (gerente). | Revisión visual. |
| **Pago simulado y modal de pago** (`PagoSimuladoPage`, `RegistrarPagoModal.jsx`) | **No modificado.** | Sin cambios. | Hereda `Ventana`/`Boton`. | Solo función `registrarPago` probada en perfil aislado; no el modal. | Prueba de flujo completo con comprobante y revisión visual. |
| **Login / PIN** (`PinPage`) | **No modificado** (usa `ControlTema`, sin cambios). | Sin cambios. | Hereda tokens. | No probado en 2.1.B. | Revisión visual. |
| **Recibos: detalle, nuevo y editar** (`ReciboDetallePage`, `ReciboFormPage`) | **No modificados** (`ReciboFila.jsx` sí, colores de icono). | Sin cambios. | Hereda tokens. | Carga en barrido (`/recibos/r_7`, `/recibos/nuevo`). | Revisión visual. |
| **Layout / navegación** (`Layout.jsx`) | Avisos quitado de `shared`; campana reemplazada por `CentroNotificaciones`; barra móvil con `accesosMoviles` explícito (gerente: Inicio, Obligaciones, Panorama; asistente: Inicio, Obligaciones, Préstamos), mismas posiciones que antes. | Permisos de rutas sin cambios (`App.jsx` no se tocó). | Revisado en escritorio y móvil. | Barrido: rutas exclusivas del gerente redirigen al asistente. | Ninguno funcional. |
| **Componentes compartidos** (`ui.jsx`) | Ver sección 4. | — | — | Usado por todas las pantallas del barrido. | — |
| **Historial, PIN, Recibos** | No modificados salvo lo indicado arriba. | — | — | — | — |

---

## 4. Sistema de diseño

### Identidad visual y colores
- Marca `#0866F5` con variantes `brand-strong #075acb`, `brand-deep #102a56`, `brand-light #479fff` y `brand-soft #e7f0ff`, en `src/index.css` (`@theme static`).
- Estados: Pendiente neutro gris, Vence hoy ámbar, Vencido rojo, Pagado verde, En procesamiento azul. Cada estado tiene fondo, texto, borde y punto.
- Tokens CSS `--pc-*` como alias de los tokens de Tailwind. Se eliminó `#1f4e8c` como color primario.

### Tipografía y encabezados
- Manrope para títulos y cifras (`--font-display`) e Inter para la interfaz (`--font-sans`), cargadas en local con `@fontsource-variable`.
- Escala `--pc-fs-*` (display, hero, title, amount, body, sm, xs, eyebrow).
- `EncabezadoPagina` (`ui.jsx`) es el encabezado común: título, texto y área de acciones. El antetítulo solo se conserva en el Dashboard.

### Componentes compartidos (creados o modificados)

| Componente | Ruta | Cambio |
| --- | --- | --- |
| `Boton` y `claseBoton` (primario, secundario, fantasma, peligro; `grande`, `btn-compact`) | `src/components/ui.jsx` | Creado en 2.1.A. |
| `EncabezadoPagina` | `src/components/ui.jsx` | Creado en 2.1.A. |
| `Indicador` (tono y destacado) | `src/components/ui.jsx` | Creado en 2.1.A. |
| `Segmentado` | `src/components/ui.jsx` | Creado en 2.1.A. |
| `Selector`, `Campo`, `Chip`, `claseInput` | `src/components/ui.jsx` | Creados en 2.1.A. |
| `Interruptor` | `src/components/ui.jsx` | 2.1.A: elástico. 2.1.B: acepta `disabled` y clase `is-disabled`. |
| `Insignia` y `TONOS`, `tonoDeEstado` | `src/components/ui.jsx` | Creados en 2.1.A. |
| `Vacio` | `src/components/ui.jsx` | Creado en 2.1.A. |
| `Ventana` | `src/components/ui.jsx` | 2.1.B: animación de salida, asa en móvil, prop `alto` y `className`. |
| `usePresencia` | `src/components/ui.jsx` | **Nuevo en 2.1.B.** Mantiene montado un panel durante su salida; con movimiento reducido se desmonta al instante. |
| `CentroNotificaciones` (y `useAvisosPendientes`) | `src/components/CentroNotificaciones.jsx` | **Nuevo en 2.1.B.** |
| `AnilloProgreso` | `src/components/AnilloProgreso.jsx` | **Nuevo en 2.1.B.** Anillo animado, reutilizado en lista y detalle de préstamos. |
| `ControlTema` | `src/components/ControlTema.jsx` | Sin cambios. |
| `useTema` | `src/components/useTema.js` | Sin cambios. |
| `indicadoresPrestamo`, `estadoPrestamo`, `interesDePago`, `interesCuota`, `totalPagoCuota` | `src/utils/prestamos.js` | `indicadoresPrestamo` y `estadoPrestamo` son **nuevos en 2.1.B**. Las demás existían. |

### Distribución y espaciado
- Contenedor principal con `--pc-content-max: 1500px`.
- Calendario: columna derecha de 360 px desde 1440 px; 340 px entre 1440 y 1599 px; 380 px desde 1600 px.
- Proveedores: directorio de 320–400 px desde 1024 px.
- Préstamos: tarjetas en rejilla `auto-fill` de mínimo 380 px.
- Configuración: menú de 290 px desde 900 px.

### Navegación
- Barra lateral en escritorio con Avisos eliminado.
- Barra inferior móvil con cuatro accesos por rol y «Más» con el resto. Contenido con margen inferior de 118 px + inset seguro para no tapar la última fila.
- Campana en el encabezado: escritorio abre panel, móvil abre hoja.

### Modos claro y oscuro
- `html[data-theme=dark]` redefine las superficies y los estados. Probado en Obligaciones, Calendario, Préstamos y Configuración en 2.1.A y 2.1.B (capturas oscuras en Préstamos y Configuración en 2.1.B).
- Tema «Sistema» sigue `prefers-color-scheme`.
- La sincronización de tema entre cabecera y Configuración funciona (`pc.theme` y `data-theme`).

### Adaptación por tamaño
- Probado a 1440, 1280, 768, 430, 390 y 375 px en el barrido de 240 cargas. Sin desbordamiento horizontal.
- Capturas móviles a 390 × 844 con escala 2; de escritorio a 1440 × 900 con escala 1; grabación de escritorio a 1280 × 800.

### Animaciones y microinteracciones
- CSS únicamente. Entrada escalonada `.reveal` con `--i`; transición de página; elevación y presión en botones; interruptor elástico; anillo que se dibuja al cargar (`ring-fill`); insignia con rebote (`badge-pop`); panel con entrada y salida (`popover-in/out`); hoja con `sheet-in/out`; cambio de mes con `month-next/prev`.
- Una sola regla global `prefers-reduced-motion: reduce` deja las duraciones en 0,01 ms.
- Motion for React y Recharts no se usaron: no hubo necesidad concreta.

### Accesibilidad
- Campana: `aria-expanded`, `aria-haspopup="dialog"`, etiqueta con el número de obligaciones que requieren atención. Foco devuelto a la campana al cerrar con Escape.
- Panel de escritorio: `role="dialog"`, `aria-labelledby`, cierra con Escape y clic fuera.
- Ventana móvil: `role="dialog"`, `aria-modal`, trampa de foco (ya existía).
- Calendario: cada día es un botón con `aria-pressed` y etiqueta con fecha, «(hoy)» y número de obligaciones.
- Cronograma de préstamos: tablas con `scope` y lista alternativa en móvil.
- Filtros con `role="group"` y etiqueta.
- **No se midió contraste formal** (WCAG). Pendiente.

### Consistencia visual entre módulos
- Todos los módulos internos usan `EncabezadoPagina`, `Indicador`, `Insignia`, `Segmentado`, `Vacio` y `claseBoton`, excepto Medios de pago, Reportes, Panorama, Historial y formularios, que no se rediseñaron.

---

## 5. Decisiones de diseño y funcionalidad

### Decisiones aprobadas por el usuario
- **2.1.A:** Pendiente gris, Vence hoy ámbar, Vencido rojo; botones con radio de 12 px; contadores del Calendario en cantidades; Manrope e Inter locales; tokens y componentes compartidos; animaciones en CSS.
- **Correcciones menores 2.1.A:** quitar antetítulos en páginas internas; compactar filtros móviles de Obligaciones; no rediseñar el Dashboard; usar la hoja inferior del Calendario como referencia de paneles; evitar que la barra inferior tape elementos.
- **2.1.B, centro de notificaciones:** panel anclado bajo la campana en escritorio; hoja inferior animada de hasta 70 % en móvil, con desplazamiento interno; «Ver todas» lleva a `/avisos`; Avisos sale del menú lateral y de «Más»; insignia = vencidas + vencen hoy + próximos 3 días, sin contar dos veces; contador que se actualiza con los estados; sin estados de lectura ni push.
- **2.1.B, préstamos:** sin campos nuevos ni cambios en modelo, store o esquema; indicadores solo con datos existentes; sin «amortización del capital».
- **2.1.B, mora e intereses:** no modificar fórmulas; documentarlas; no sumar intereses al saldo automáticamente; revisión de la lógica financiera para Codex.
- **2.1.B, resto:** Calendario, Proveedores y Configuración con estética premium; no limitar el rediseño a colores y tipografía.
- **2.1.B, validación:** notificaciones excluyen pagadas; permisos por rol; indicadores de préstamo iguales a los datos reales; solo `feat/frontend-polish`.
- **Aprobación final de 2.1.B:** dada por el usuario al cierre de la fase, con la instrucción de detenerse y no iniciar 2.1.C sin nuevas instrucciones.

### Decisiones tomadas por iniciativa propia (con justificación)
- **Calendario entre 768 y 1439 px:** la agenda pasa debajo en dos columnas y el día se abre en diálogo. Motivo: a 1280 px la columna lateral partía nombres dentro de la palabra (p. ej. «Distribuid-ora»); la captura de 1280 px mostró el problema.
- **Clic repetido en un día deselecciona.** Motivo: patrón habitual de calendario; sin esto no había forma de cerrar la selección en escritorio.
- **Atenuación de días pasados** y barra superior en hoy. Motivo: distinguir hoy y selección sin depender solo del color de estado.
- **Proveedores:** la insignia de pendientes del directorio usa rojo solo si hay vencidas. Motivo: coherencia con la semántica de estados aprobada.
- **Cronograma de préstamos con filtro** (Todas, Por pagar, Pagadas). Motivo: el detalle anterior solo mostraba pendientes y el usuario pidió ver también las pagadas.
- **Nota de mora registrada** en el detalle, separada del saldo. Motivo: la mora existe solo como dato de pagos y no puede sumarse al saldo sin decisión financiera.
- **Hoja de notificaciones móvil con cierre absoluto**, para que el botón de cerrar no reduzca el ancho de la lista.
- **Configuración en móvil:** el ítem activo sin sección abierta no se resalta.
- **Textos cortos en los filtros de Obligaciones** («Estado: todos», «Categoría: todas») para caber en móvil.

### Desviaciones respecto a PROMPT_MAESTRO.md
- Ninguna desviación de decisión aprobada.
- **Desviación de alcance:** el PROMPT_MAESTRO pedía «Motion for React y Recharts» solo con necesidad concreta. No se usaron, así que no hay desviación.
- **Pendiente de documentar:** `PROMPT_MAESTRO.md` no registra la aprobación final de 2.1.B. Se actualiza en esta fase (ver sección 11).

### Propuestas pendientes de aprobación
- Ninguna propuesta nueva pendiente de aprobación. Las decisiones de 2.1.B quedaron aprobadas.

### Funcionalidades redundantes eliminadas o reorganizadas
- **Avisos como entrada de menú** (lateral y «Más»): eliminado. Su contenido vive en la campana y en `/avisos` (vista completa).
- **Calendario y Obligaciones:** el Calendario muestra solo cantidades en la cabecera del mes; el detalle de importes y estados sigue en la agenda y en Obligaciones. No se encontró duplicación funcional adicional.
- **Antetítulos** (PLANIFICACIÓN, GESTIÓN, CONTROL FINANCIERO, DIRECTORIO, TU ESPACIO): retirados en páginas internas por la corrección menor de 2.1.A; se conservan en el Dashboard.

---

## 6. Validación funcional

| Punto | Resultado | Evidencia |
| --- | --- | --- |
| Restricciones del gerente | **Conservadas.** Rutas `metodos`, `estadisticas`, `reportes` e `historial` redirigen al asistente. | Barrido (rutas exclusivas del gerente; redirección verificada en cada carga de asistente). |
| Restricciones del asistente | **Conservadas.** Botones de alta y edición de préstamo y proveedor solo para el asistente; el interruptor de avisos está deshabilitado para el asistente. | Barrido (botones por rol) y revisión de código. |
| Registro y consulta de obligaciones | **Conservado.** Listado, búsqueda, filtros y alta sin cambios de lógica. | Barrido y 12 enlaces coherentes en Obligaciones. |
| Pagos manuales y comprobantes | **Conservado en lógica.** `registrarPago` no se modificó. | Prueba aislada de `registrarPago` (perfil de Chrome aislado) con foto de prueba; el modal `RegistrarPagoModal` **no se probó** en 2.1.B. |
| Cálculos financieros | **Conservados.** `resumenPrestamo`, `calcularCuotas`, `registrarPago`, `interesDePago` y `totalPagoCuota` no se modificaron. | Revisión de código y comparación de cifras con los datos. |
| Panorama de los últimos 12 meses | **Conservado.** `EstadisticasPage` no se modificó. | Carga en barrido; sin prueba de cifras. |
| Reportes mensuales | **Conservados.** `ReportesPage` no se modificó. | Carga en barrido; sin prueba de PDF en 2.1.B. |
| Gestión de préstamos | **Conservada.** Lista y detalle nuevos; formulario sin cambios. | Cifras del préstamo p_15 coinciden con los datos. |
| Gestión de proveedores | **Conservada.** Misma asociación por ID o nombre. | Barrido y navegación móvil. |
| Configuración de medios de pago | **Conservada.** `MetodosPage` no se modificó. Solo cambió la ventana. | Carga en barrido. |
| Integraciones simuladas | **Siguen simuladas.** Notificaciones al dispositivo, correo de reportes, Mercado Pago y pasarela. No se presentan como reales. | Texto en la interfaz y documentación. |

---

## 7. Pruebas y evidencias

### Resultados reales

| Prueba | Resultado |
| --- | --- |
| **Compilación** (`npm run build`, Vite 8) | Correcta. Última: `✓ built in 1.04s`. |
| **Lint** | **No disponible.** No hay `eslint.config.*` ni `.eslintrc*` ni script de lint en `package.json`. |
| **Pruebas unitarias** (`node --test src/data/demoRules.test.js src/data/dashboard.test.js`) | 4 de 4 correctas. **No se añadieron pruebas nuevas** para `indicadoresPrestamo`, `estadoPrestamo` ni `CentroNotificaciones`. |
| **`git diff --check`** | Sin errores de espacios. Hay advertencias de fin de línea (LF/CRLF) que no son errores. |
| **Pruebas de integración** | No hay en el repositorio. Las pruebas de navegador se hicieron con scripts externos al repositorio (ver abajo). |
| **Barrido visual y responsive** | Chrome headless por CDP. **Primera pasada: 240 cargas, 0 fallos.** Segunda pasada (tras cambiar el calendario): 240 cargas, 1 fallo transitorio (`/deudas`, gerente, tema oscuro, 1440 px: `sin h1` y `sin campana` en 650 ms). Esa carga repetida 15 veces: correcta y sin errores. |
| **Desbordamiento horizontal** | Ninguno en las 240 cargas de ambas pasadas. |
| **Errores de consola y excepciones** | Ninguno capturado en las 240 cargas ni en la repetición de 15. |
| **Ambos roles y temas** | Probados en el barrido completo. |
| **Reactividad de notificaciones** | Insignia = 10 esperadas; panel sin pagadas ni duplicados; tras pagar una obligación, 9 y la obligación sale del panel. |
| **Coherencia entre pantallas** | Enlaces de Dashboard (5), Obligaciones (12) y Calendario (7): importes y estados coinciden. Pendiente total S/ 8,200.30 y 7 vencidas coinciden entre pantallas. |
| **Indicadores de préstamo** | Saldo S/ 6,450.00; pagado S/ 6,450.00; total S/ 12,900.00; mora S/ 4.59; 6 filas. Todo coincide con `resumenPrestamo` y `interesCuota`. Texto «amortización» ausente. |
| **Movimiento reducido** | Emulado con `Emulation.setEmulatedMedia`. `mediaReduce: true`; `reveal`, anillo y `main-content` duran `1e-05s`; la hoja móvil se cierra sin esperar. El valor final del anillo (147.655 px para 50 %) se leyó del estilo calculado, pero **la comparación exacta no quedó concluyente en el script**. |
| **Validación de tableta (768 px)** | Cubierta por el barrido (sin desborde ni errores). Sin captura de 2.1.B. |

### Pruebas no ejecutadas y por qué
- **Pruebas unitarias de la lógica nueva** (`indicadoresPrestamo`, `estadoPrestamo`, panel de notificaciones): no se escribieron en esta fase. Quedan para Codex.
- **Flujo completo de pago con `RegistrarPagoModal`:** no se probó el modal; solo la función del store.
- **Accesibilidad formal** (contraste, lector de pantalla): no se midió.
- **PDF de Reportes** y **Panorama** con datos: no se revisaron en 2.1.B.
- **Lint:** no hay configuración.
- **Pruebas en Supabase real:** no aplicable, la persistencia remota está desactivada (`hayNube = false`).

### Evidencias (sin duplicados)

Carpeta `docs/redesign/evidencias/etapa-2-1b/`:

| Archivo | Tamaño | Contenido |
| --- | --- | --- |
| `notificaciones-escritorio.png` | 1440 × 900 | Panel de la campana (gerente, claro). |
| `notificaciones-movil-hoja.png` | 780 × 1688 (2×) | Hoja móvil (asistente, claro). |
| `notificaciones-vista-completa.png` | 1440 × 900 | `/avisos` restilizada. |
| `calendario-escritorio-dia.png` | 1440 × 900 | Calendario con día seleccionado (asistente, claro). |
| `prestamos-escritorio.png` | 1440 × 900 | Lista de préstamos. |
| `prestamo-detalle-escritorio.png` | 1440 × 900 | Detalle claro. |
| `prestamo-detalle-escritorio-oscuro.png` | 1440 × 900 | Detalle oscuro. |
| `prestamo-cronograma-movil.png` | 780 × 1688 (2×) | Cronograma en móvil. |
| `proveedores-escritorio-ficha.png` | 1440 × 900 | Directorio y ficha. |
| `proveedores-movil-ficha.png` | 780 × 1688 (2×) | Ficha móvil. |
| `configuracion-escritorio-oscuro.png` | 1440 × 900 | Apariencia en oscuro. |
| `configuracion-movil-notificaciones.png` | 780 × 1688 (2×) | Notificaciones en móvil. |
| `obligaciones-movil-final-lista.png` | 780 × 1688 (2×) | Final de la lista sobre la barra inferior. |
| `recorrido-escritorio.webm` | 1280 × 800, 13,6 s | Panel de campana, cambio de mes, diálogo del día, anillo, filtro del cronograma. |
| `recorrido-movil.webm` | 390 × 844, 11,3 s | Hoja de notificaciones, hoja del día, directorio↔ficha. |

Carpeta `docs/redesign/evidencias/etapa-2-1a/` (sesión anterior, sin cambios en esta fase): 10 JPG. **Las de escritorio están reducidas a 800 px**, no a resolución original; el usuario pidió originales para 2.1.B, no las rehizo.

Scripts de validación (fuera del repositorio, no versionados): `C:\Users\DIEGO\AppData\Local\Temp\claude\s\028280011137\scratchpad\` (`cdp.mjs`, `validar.mjs`, `evidencias.mjs`, `video.mjs`, `repetir.mjs`). Si Codex necesita repetir la validación, conviene moverlos al repositorio en una tarea aparte; hoy dependen de un perfil de Chrome local en `C:/Program Files/Google/Chrome`.

---

## 8. Problemas y riesgos

### Errores conocidos
- **Calendario, 1440 px:** los nombres muy largos, como «Municipalidad de Trujillo», pueden partirse dentro de una palabra. Se aplicó guionado, pero no hay corte perfecto.
- **Carga transitoria:** en una pasada, `/deudas` como gerente en oscuro a 1440 px no montó en 650 ms. Repetida 15 veces sin fallo. Sospecha: temporización del script, no de la aplicación. No se confirmó.
- **Anillo de progreso con movimiento reducido:** el valor final se leyó correctamente en un caso, pero la verificación no quedó cerrada.
- **Errores transitorios de Vite durante ediciones** (`TONOS is not defined`, `AnilloProgreso` sin export): aparecieron mientras se editaba y se corrigieron. No quedan en el código actual (el build pasa).

### Regresiones posibles
- **`Ventana`** es usada por Medios de pago, Reportes, formularios y el modal de pago. Ahora tiene animación de salida y prop `alto`. No hay pruebas de esos flujos en 2.1.B.
- **`Interruptor`** se usa en Obligaciones y Configuración; se añadió `disabled`.
- **`.toolbar` en móvil** pasó a dos columnas en Obligaciones. Revisar formularios que usen esa clase.
- **Clases globales** (`.panel`, `.surface`, `.btn`, `.kpi`, `.amount`, `.empty-state`, `.segmented`) se usan en pantallas no rediseñadas. Pueden verse distintas.
- **`.settings-*`, `.loan-*`, `.schedule-item` y `.provider-*`** se reemplazaron en `operaciones.css`. Cualquier otra pantalla que dependa de esas clases se verá diferente.
- **`PrestamoDetallePage` ya no usa `loan-mobile-schedule` ni `loan-desktop-card`.** Si Codex los referencia, fallarán.

### Deuda técnica
- Estilos duplicados entre `index.css` y `operaciones.css` (`.operations-*`, `.schedule-item`).
- Muchos estilos en `style` inline y `!important` en la regla global de movimiento reducido.
- `AdministracionDemoPages.jsx` agrupa Proveedores, Medios de pago, Panorama y Reportes en un solo archivo.
- `ui.jsx` creció y mezcla componentes, tonos y un hook (`usePresencia`). Conviene separar.
- `CalendarioPage.jsx` tiene 312 líneas, con lógica de calendario, agenda y diálogo.

### Dependencias nuevas
- `@fontsource-variable/manrope` ^5.3.2 y `@fontsource-variable/inter` ^5.3.1. Fuentes locales, sin conexión externa.

### Problemas de seguridad
- **Ninguno introducido por esta fase.** No se tocaron permisos reales, autenticación ni persistencia.
- **Preexistentes** (documentados en `ESTADO_ACTUAL.md`): los permisos son solo del cliente; el esquema de prototipo tiene políticas anónimas abiertas y almacenamiento público de comprobantes. Requiere revisión antes de cualquier conexión real.
- Los datos de demostración viven en `localStorage` y `sessionStorage`; el PIN se guarda con hash en `src/config/pins`.

### Limitaciones funcionales
- **Avisos son internos.** No hay notificaciones al dispositivo ni estado de lectura. Lo dice la interfaz.
- **Configuración de avisos** y horario se guardan localmente y no envían nada.
- **Préstamos: saldo solo cuotas.** Ver bloque de riesgos financieros abajo.
- **Panel de notificaciones en escritorio no atrapa el foco** (es un popover, por diseño). Al cerrarse devuelve el foco a la campana.

### Bloqueos
- Ninguno para lo implementado.
- **Lógica financiera de préstamos:** queda explícitamente para Codex.

### Riesgos de integración con el trabajo de Codex
- Conflictos amplios en estilos y componentes compartidos (sección 1).
- Si Codex cambia `resumenPrestamo`, `calcularCuotas` o `registrarPago`, las cifras de Préstamos y Notificaciones cambian. Las pruebas de coherencia descritas en la sección 7 deben repetirse.
- `montoTotal` de préstamo: se valida en `store.js` (líneas 304–305), se asigna en `crearPrestamo` (línea 615) y se recalcula como suma de cuotas en `editarPrestamo` (línea 711), se persiste en `persistencia.js` y se calcula en `PrestamoFormPage.jsx`. **No se muestra** en pantallas de lectura. Antes de cambiar su significado, revisar esos puntos.

### Riesgo de lógica financiera (documentado, no modificado)
- **Saldo** = suma de `monto` de cuotas no pagadas (`resumenPrestamo`), sin mora ni interés.
- **Cuotas** no separan capital e intereses; todas tienen el mismo `monto` (`calcularCuotas`).
- **Mora/interés** solo existe al registrar un pago (`registrarPago` con `interes` entre 0 y el monto de la cuota). **No hay mora automática** sobre cuotas vencidas; no se encontró código que la calcule.
- **`montoTotal`**: en el alta se calcula en el formulario como suma de cuotas; al editar, `editarPrestamo` lo recalcula como suma de cuotas. No se encontró divergencia en el código, pero no se probó con datos que la provoquen.
- Pendiente de decisión: si el saldo debe incluir mora devengada, y si se requiere separar capital de intereses (cambio de modelo).

---

## 9. Próximos pasos para Codex

### P0 · Bloqueantes para funcionamiento, seguridad o exposición
1. **Revisar y decidir la lógica financiera de préstamos.** Archivos: `src/data/store.js` (`resumenPrestamo` líneas ~732–744, `calcularCuotas` ~589, `registrarPago` ~499, `editarPrestamo` ~671), `src/utils/prestamos.js`. Criterios: decisión documentada de si el saldo incluye mora y si `montoTotal` debe validarse contra la suma de cuotas; las cifras de Préstamos siguen coincidiendo con los datos. Dependencias: ninguna. Conflictos: alto con cualquier cambio en `store.js`.
2. **Seguridad del esquema de prototipo** (ya conocido, no nuevo): políticas anónimas y almacenamiento público. Archivos: esquema Supabase (fuera de esta fase). Antes de cualquier conexión real.

### P1 · Funcionalidades y correcciones importantes
3. **Pruebas unitarias nuevas:** `indicadoresPrestamo`, `estadoPrestamo` (`src/utils/prestamos.js`) y la lógica de `agruparAvisos` consumida por `CentroNotificaciones.jsx`. Criterio: `node --test` cubre totales, pagadas excluidas y no duplicados.
4. **Revisión visual de Medios de pago, Reportes, Panorama, Historial y formularios** (`src/pages/AdministracionDemoPages.jsx`, `PrestamoFormPage.jsx`, `ReciboFormPage.jsx`, `HistorialPage`). Criterio: capturas en claro y oscuro, 1440/390 px, sin desborde ni errores.
5. **Flujo completo de pago:** probar `RegistrarPagoModal.jsx` con comprobante y mora, y revisar `PagoSimuladoPage.jsx`. Criterio: el pago aparece en Obligaciones, Calendario, notificaciones y Reportes.
6. **Validación de Calendario en tableta y oscuro:** capturas nuevas (no duplicadas). Archivo: `src/pages/CalendarioPage.jsx`, `src/index.css` (bloques `.calendar-*`).
7. **Revisión del diff externo** de `CalendarioPage.jsx`, `DeudasDemoPages.jsx` y `operaciones.css` (sección 1). Antes del commit.
8. **Accesibilidad formal:** medir contraste de tokens (`src/index.css`, `@theme static`) en claro y oscuro.

### P2 · Refinamientos visuales y mejoras secundarias
9. Captura de Obligaciones en tableta (768 px) y revisión de la columna de estados.
10. Revisión del modal de alta/edición de proveedor (`AdministracionDemoPages.jsx`) con el nuevo estilo.
11. Mover los scripts de validación del scratchpad al repositorio, si se quieren mantener.
12. Separar `ui.jsx` (componentes, tonos, `usePresencia`) y reducir estilos duplicados entre `index.css` y `operaciones.css`.
13. Reemplazar `window.confirm` en «Restablecer demostración» por un diálogo propio, si se quiere consistencia.
14. Reducir `!important` en la regla de movimiento reducido.
15. Captura de 2.1.A a resolución original (las de escritorio están a 800 px).

---

## 10. Informe de eficiencia

Información verificable de esta sesión:

- **Agentes/subagentes:** **ninguno utilizado.** No se lanzó ninguna delegación con la herramienta de agentes.
- **Modelos:** la sesión empezó con Sonnet 5.5; el usuario cambió a Haiku 5.5 con `/model` en el turno de aprobación de 2.1.B. Este informe lo redacta Haiku 5.5.
- **Consumo de tokens:** **no disponible de forma verificable.** El entorno solo mostró un contador de tokens restantes, sin desglose de entrada y salida. No se inventan cifras.
- **Pruebas ejecutadas (conteo real en la sesión):**
  - `npm run build`: 3 veces, todas correctas.
  - `node --test`: 2 veces, 4/4 cada una.
  - `git diff --check`: 2 veces, sin errores de espacios.
  - Barrido Chrome headless: 2 pasadas completas (240 cargas cada una) y una repetición de 15 cargas.
  - Scripts de capturas y grabaciones: 3 pasadas completas, 1 de hoja móvil y 2 de verificación de video.
- **Reintentos y errores corregidos durante la sesión:**
  - Tokens CSS circulares tras una sustitución masiva (ya corregido en 2.1.A).
  - Errores transitorios de Vite durante la edición de Préstamos (`TONOS` y `AnilloProgreso`).
  - Botón de cerrar que reducía la lista en la hoja móvil de notificaciones.
  - Solapamiento de nombres en Calendario a 1280 px (se cambió el punto de corte a 1440 px).
  - Verificación de cifras: una afirmación mía en `ESTADO_ACTUAL.md` sobre el uso de `montoTotal` era falsa; se corrigió tras buscar en el código (ver sección 11).
- **Bloqueos y soluciones:**
  - Chrome headless con script propio (sin Playwright): se usó `chrome.exe` por CDP. Se descartó Playwright porque no está instalado.
  - Python no disponible en la máquina: las ediciones se hicieron con Edit y con `sed`/`node`.
- **Métricas no disponibles:** tiempo total, número exacto de llamadas por herramienta y coste económico.

---

## 11. Entregables y estado de documentos

- **Este informe:** `docs/redesign/INFORME_CLAUDE.md`.
- **`ESTADO_ACTUAL.md`:** actualizado con 2.1.B, la documentación de saldo, mora e intereses, y la corrección de la afirmación sobre `montoTotal`. Se añadió la aprobación de la fase.
- **`INDICE_VISUAL.md`:** ya incluía las evidencias de 2.1.B; se añadió nota sobre las capturas de 2.1.A a 800 px y la ausencia de capturas de Calendario oscuro y tableta.
- **`PROMPT_MAESTRO.md`:** se añadió el registro de la aprobación final de 2.1.B, porque es una decisión nueva del usuario. No hay otras decisiones nuevas.

### Lo que NO se hizo
- No hubo merge ni PR. Sí hubo un commit (`b708465`) y su publicación en `feat/frontend-polish`.
- No se tocó `main` ni `feat/frontend-redesign`.
- No se implementó 2.1.C.
- No se modificó la lógica financiera, permisos, persistencia ni integraciones.
