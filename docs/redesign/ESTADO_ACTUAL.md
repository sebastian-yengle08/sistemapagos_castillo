
# Etapa 3.3.1 · Observaciones del prototipo

En respuesta a la presentación del 10 de diciembre de 2026 se retiró el módulo Calendario; los vencimientos, filtros de fecha, avisos y cronogramas permanecen. La futura pasarela admite solo tarjetas. Las billeteras y cuentas históricas se conservan inactivas y los pagos manuales mantienen sus medios y comprobantes. Las secciones siguientes describen etapas históricas.

## Etapa 2.1.C.4 — estabilización del frontend

El detalle conserva montada la página de origen al abrirse desde Inicio, Obligaciones, Calendario y Notificaciones; la reserva del espacio de la barra de desplazamiento evita el cambio de ancho al bloquear el fondo. Se unificó la terminología visible de los formularios y se aclararon los caracteres admitidos para titulares. En una sesión local aislada se verificaron navegación, permisos por perfil, edición, registro manual, alta de proveedor y acceso a los controles móviles. Son comprobaciones de demostración: pasarela real, correo automático, notificaciones push, documentos de origen y auditoría individual siguen pendientes de integración o implementación.

## Etapa 2.1.C.3 — refinamiento para revisión

Medios de pago incorpora carrusel de medios activos con flechas, indicadores y gesto táctil; las acciones administrativas permanecen en la lista. Panorama utiliza una paleta categórica diferenciada, total central y resaltado sincronizado; Reportes aclara los indicadores sin cambiar sus cálculos. El detalle de obligaciones usa panel lateral u hoja móvil expandible y conserva filtros y desplazamiento al cerrarse desde el listado. Se reutilizan los flujos y permisos existentes. El modelo actual no registra documentos de origen ni identifica de forma inequívoca cada evento del historial por obligación: se muestran solo creación, pago y vencimiento programado disponibles. Pendiente de revisión manual.

## Etapa 2.1.C.2.1 — correcciones para revisión

Panorama recupera líneas de referencia alineadas con el eje y denomina «Pagado» al indicador existente. El selector compartido incluye iconos. Reportes abre comprobantes en visor independiente, con ampliación y descarga para imágenes y PDF disponibles; el gerente conserva acceso de consulta. El PDF mensual utiliza el símbolo oficial, período en español, indicadores destacados y colores de estado, conservando la paginación. La composición de 2.1.C.2 fue aprobada por el usuario; estas correcciones quedan pendientes de revisión manual.

## Etapa 2.1.C.2 — Panorama y Reportes para revisión

Panorama prioriza los indicadores del mes seleccionado, usa barras proporcionales a una escala común de 12 meses y sincroniza selección, lista y distribución del total por categoría. La lista muestra cinco pendientes inicialmente y permite desplegar el resto. Reportes separa vencimientos de pagos efectivos, conserva el saldo y los estados actuales, y ofrece PDF con tablas paginadas y encabezados repetidos. El envío automático sigue sin implementar. Las fechas civiles se muestran por componentes; los datos de demostración se generan en `src/data/seed.js` relativos al día de creación en Lima, por lo que capturas de perfiles recién inicializados en días distintos pueden diferir. La etapa 2.1.C.1.1 quedó aprobada visualmente por el usuario; 2.1.C.2 queda pendiente de su revisión manual.

## Etapa 2.1.C.1.1 — correcciones para revisión

La cuadrícula del calendario usa los colores del estado compartido y la agenda denomina «Por vencer» al filtro que agrupa pendientes y próximas. Los indicadores principales se ampliaron en Obligaciones, Calendario, Préstamos y Reportes (pagos efectivos); Panorama separa importe e insignia. En Medios de pago se añadieron iconos a las acciones e insignia de predeterminado, conservando la lógica. Verificación focalizada en escritorio y móvil, ambos temas; pendiente de nueva revisión manual del usuario.

## Etapa 2.1.C.1 — trabajo en curso

Clasificación compartida de vencimiento, insignias y ajustes de indicadores; calendario incorpora selector de mes. Reportes identifica sus estados y saldo como actuales: no existe instantánea comprobada del cierre histórico. La validación visual integral y los pendientes de consolidación se registran en el informe de entrega; no declarar la etapa aprobada hasta completarlos.

# Estado actual del frontend

Actualizado el 9 de diciembre de 2026 a partir del código de `feat/frontend-redesign` y las verificaciones registradas en esta conversación. La rama activa contiene una demostración local. Los estados visuales representan trabajo realizado y problemas comunicados por el usuario, no una aprobación final de cada módulo.

## Etapa 2.1.B — Módulos (9 de diciembre de 2026, rama `feat/frontend-polish`)

Pendiente de revisión. Publicado en `feat/frontend-polish` (commit `b708465`), sin PR ni merge. Decisiones registradas en `PROMPT_MAESTRO.md`. No se modificaron `store.js`, el modelo de datos, las fórmulas financieras, permisos, Mercado Pago ni la infraestructura de notificaciones y correo.

- **Centro de notificaciones (`src/components/CentroNotificaciones.jsx`).** La campana es un botón con `aria-expanded` e insignia. En escritorio (más de 900 px) abre un panel anclado de 392 px con desplazamiento interno que no bloquea la interfaz y se cierra con Escape, clic fuera, el propio botón o al navegar, devolviendo el foco a la campana. En tableta y móvil abre una hoja inferior animada de hasta 70 % de la altura. Agrupa Vencidas, Vencen hoy y Próximos 3 días con `agruparAvisos` (cada obligación en un solo grupo, pagadas excluidas), muestra hasta cinco por grupo con «Ver N más», estado vacío «Estás al día» y «Ver todas» hacia `/avisos`. La insignia cuenta esos tres grupos sin duplicados y se recalcula con `useDatos`. Avisos salió del menú lateral y de «Más»; la barra inferior móvil usa rutas explícitas (`accesosMoviles`). `/avisos` queda como vista completa con componentes compartidos.
- **Paneles.** `Ventana` anima también la salida (`usePresencia`, 220 ms; desmontaje inmediato con movimiento reducido), muestra un asa en móvil y admite altura máxima. La navegación inferior fija deja 118 px de margen al final del contenido.
- **Calendario.** Etiquetas de hasta dos líneas con barra de estado, conteo por día, días pasados atenuados, hoy con barra superior y número relleno, selección con contorno y nuevo clic para deseleccionar. Cambio de mes con desplazamiento direccional. La columna del día y la agenda fija van a la derecha desde 1440 px; entre 768 y 1439 px la cuadrícula ocupa todo el ancho, la agenda pasa debajo en dos columnas y el día se abre en diálogo; en móvil sigue la hoja inferior. Se retiró el antetítulo.
- **Préstamos.** Lista con indicadores globales, tarjetas con anillo de progreso animado, estado (Al día, cuotas vencidas o completadas), saldo pendiente de cuotas, pagado en cuotas, total programado y próxima cuota. El detalle muestra resumen, nota de mora registrada y cronograma completo filtrable (Todas, Por pagar, Pagadas) con barra de estado por cuota, marca de próxima o atrasada, mora o interés e importe pagado; en móvil, lista de dos líneas. Los valores salen de `resumenPrestamo` mediante `indicadoresPrestamo` (`src/utils/prestamos.js`), que no altera fórmulas. No se usa «amortización del capital».
- **Proveedores.** Directorio con búsqueda, iniciales, documento y medio, conteo de pendientes (rojo si hay vencidas) y estado vacío con limpieza de búsqueda. Ficha con pendiente de pago, cantidad, vencidas, medio de recepción y obligaciones con insignia. En pantallas menores a 1024 px directorio y ficha se alternan con «Directorio» para volver. El gerente consulta; el asistente crea y edita.
- **Configuración.** Menú agrupado (Cuenta, Preferencias y, para el gerente, Administración), cabecera por sección, filas de ajuste, tarjetas de tema con vista previa sincronizadas con el encabezado, interruptor de avisos (solo gerente, como antes), aviso explícito de que el envío al dispositivo no está implementado y vista previa simulada. En móvil, lista y sección se alternan.
- **Correcciones menores.** Sin antetítulo en Obligaciones y Calendario (el Dashboard conserva el suyo). Filtros móviles de Obligaciones en dos columnas y con textos cortos. Dashboard sin cambios de composición.

### Saldo, intereses y mora de préstamos (documentación, sin cambios)

- `calcularCuotas` (`src/data/store.js`) crea cuotas de igual `monto` (`montoCuota`) en la misma fecha de cada mes. Las cuotas no separan capital e intereses. `crearPrestamo` guarda `montoTotal` tal como llega del formulario (suma de cuotas calculada en `PrestamoFormPage.jsx`); `editarPrestamo` lo recalcula como suma de cuotas. `montoTotal` se valida en el store y se persiste, pero las pantallas de lectura (lista y detalle) no lo muestran.
- `resumenPrestamo` (`src/data/store.js`) devuelve `saldo` como suma del `monto` de las cuotas no pagadas, `totalCuotas` como suma del `monto` de todas, la cantidad pagada y la primera fecha pendiente. El saldo no incluye mora ni intereses, por eso se rotula «Saldo pendiente de cuotas».
- La mora o interés solo existe al registrar un pago: `registrarPago` acepta `interes` en cuotas de préstamo (entre 0 y el monto de la cuota) y guarda `pago.monto = monto + interes`. `interesDePago` e `interesCuota` (`src/utils/prestamos.js`) devuelven `pago.interes` o, en pagos antiguos, el excedente de `pago.monto` sobre la cuota. `totalPagoCuota` devuelve `pago.monto` si está pagada y, si no, `monto + interesCuota` (igual al monto, porque no hay pago).
- No se calcula mora automática sobre cuotas vencidas. La interfaz muestra «Pagado en cuotas» como monto programado de las cuotas pagadas (`totalCuotas − saldo`), el importe realmente pagado por cuota y la mora registrada por separado, sin sumarla al saldo.
- **Pendiente para Codex:** revisar si el saldo debe considerar mora devengada, si `montoTotal` debe validarse contra la suma de cuotas y si se requiere separar capital e intereses (exige cambio de modelo).

Verificación 2.1.B: `npm run build` correcto; `node --test src/data/demoRules.test.js src/data/dashboard.test.js` 4/4; `git diff --check` sin errores. Validación en Chrome headless real con perfil aislado (`informe-validacion.json` generado fuera del repositorio): 240 cargas (dos roles, dos temas; 1440, 1280, 768, 430, 390 y 375 px; Inicio, Obligaciones, Calendario, Préstamos, detalle, Proveedores, Configuración y Notificaciones, más rutas por rol) sin desbordamiento, errores de consola ni excepciones (en la última pasada, una carga de Obligaciones como gerente, tema oscuro y 1440 px no terminó de montarse en los 650 ms de espera; repetida 15 veces cargó siempre bien y sin errores); las rutas de gerente redirigen al asistente; botones de alta y edición solo para el asistente; Avisos ausente del menú. Insignia igual a las 10 obligaciones esperadas, sin pagadas ni duplicados en el panel; al registrar un pago en el perfil aislado bajó a 9 y la obligación salió del panel. Indicadores del préstamo iguales a los datos (S/ 6,450.00, S/ 6,450.00, S/ 12,900.00, mora S/ 4.59, 6 filas). Importes y estados de cada enlace a obligaciones coherentes en Dashboard, Obligaciones y Calendario; pendiente total S/ 8,200.30 y 7 vencidas coinciden entre pantallas. Con `prefers-reduced-motion: reduce` emulado por el protocolo de Chrome, entradas, anillo y hoja duran 0,01 ms y la hoja se desmonta al instante.

## Etapa 2.1.A — Sistema de diseño (9 de diciembre de 2026, rama `feat/frontend-polish`)

Aprobada visualmente el 9 de diciembre de 2026. Publicada en el commit `b708465` de `feat/frontend-polish`. Decisiones registradas en `PROMPT_MAESTRO.md`.

- **Tokens.** `src/index.css` concentra un único juego de tokens en `@theme static`: marca `#0866F5` (con variantes fuerte, profunda, luminosa y suave), superficies, texto, bordes y estados semánticos (`pend`, `pag`, `venc`, `info`, con fondo, texto, borde y punto) redefinidos para el tema oscuro. Las variables `--pc-*` de las clases CSS son alias de esos tokens. Se eliminó `#1f4e8c` y los `body`, `:root` y bloques de movimiento reducido duplicados. Se añadieron escala tipográfica (`--pc-fs-*`), radios, sombras y duraciones y curvas de movimiento (`--pc-dur-*`, `--pc-ease-*`).
- **Tipografía.** Manrope (títulos y cifras) e Inter (interfaz) se cargan localmente en WOFF2 mediante `@fontsource-variable/manrope` y `@fontsource-variable/inter`, importados en `src/main.jsx`.
- **Componentes (`src/components/ui.jsx`).** `Boton` y `claseBoton` (primario, secundario, fantasma, peligro), `EncabezadoPagina`, `Indicador`, `Segmentado`, `Selector`, `Interruptor`, `Insignia` con tonos compartidos (`TONOS`, `tonoDeEstado`), `Vacio`, `Tarjeta`, `Campo`, `Chip` y `Ventana` usan los tokens. Semántica de estado: pendiente neutro, vence hoy ámbar, vencida rojo, pagado verde y en proceso azul.
- **Movimiento.** Entrada escalonada reutilizable (`.reveal` con `--i`), transición de página, botones con elevación y presión, interruptor elástico, cambio de mes con fundido y una sola regla global de `prefers-reduced-motion`. Se conservan las animaciones aprobadas del dashboard (contador, barras, figura flotante).
- **Pantallas.** Dashboard conserva su composición aprobada con el encabezado y botón compartidos. Obligaciones incorpora indicador protagonista, barra de filtros con búsqueda, selectores e interruptor, tabla con icono por categoría e insignias, contador de resultados, limpieza de filtros y estado vacío; en móvil usa lista compacta de indicadores y filas de dos líneas. Calendario incorpora encabezado con navegación mensual, indicadores de conteo, cuadrícula con hoy y selección, etiquetas semánticas, leyenda, panel del día en escritorio, hoja inferior en móvil y agenda con filtro segmentado. Su lógica (rango de meses, conteos sin importes, exclusión de pagadas) no cambió.
- **Efectos globales.** Fuentes, tokens, insignias y controles de `ui.jsx` también afectan a los demás módulos, que se revisarán en 2.1.B y 2.1.C.

Verificación: `npm run build` correcto; `node --test src/data/demoRules.test.js src/data/dashboard.test.js` 4/4; `git diff --check` sin errores. En navegador, 60 combinaciones de Dashboard, Obligaciones y Calendario (dos roles, dos temas, 1440, 1280, 768, 430 y 375 px) sin desbordamiento horizontal ni pantallas vacías, y 32 cargas de los demás módulos (1440 y 390 px) sin desbordamiento ni redirecciones. Se probaron selección de día, panel lateral, hoja inferior móvil y filtros. No se emuló `prefers-reduced-motion` en el navegador; la regla se revisó en el código.

## Entorno y alcance

- React, Vite, JavaScript, Tailwind CSS, React Router y Supabase como dependencia existente. La persistencia activa fija `hayNube = false` en `src/data/persistencia.js` y usa datos locales de demostración.
- El acceso con PIN y las restricciones por perfil funcionan en el cliente. Las rutas y el store aplican restricciones locales. Esto no verifica autorización de backend. El esquema de prototipo contiene políticas anónimas abiertas y almacenamiento público de comprobantes, por lo que requiere revisión antes de cualquier conexión real.
- El gerente supervisa, administra y consulta proveedores. El asistente registra obligaciones, gestiona proveedores y préstamos y registra pagos manuales o simulados.
- Etapa 1.1 aprobada visualmente en sus fundamentos. El bloque de cinco módulos pasó una revisión acotada en ambos perfiles, temas y tamaños. La etapa 2 no debe considerarse cerrada.
- [INDICE_VISUAL.md](./INDICE_VISUAL.md) identifica las referencias originales y las evidencias de demostración, incluidas las que corresponden a estados anteriores del código.

## Módulos

| Módulo | Estado funcional y comprobación registrada | Estado visual y trabajo pendiente |
| --- | --- | --- |
| Login | PIN local con bloqueo de intentos y sesión. Ambos perfiles se usaron en navegador. | Composición dividida, marca y figura azul aprobadas en etapa 1.1. Mantener y comprobar alturas y teclado móvil. |
| Dashboard gerente | Resumen y serie de 12 meses calculados desde recibos locales. Se comprobó selección mensual con teclado y detalle desplegable. | Fundamentos aprobados. Verificar coherencia con Panorama y datos anteriores al cambio de año. |
| Dashboard asistente | Cola por hoy, vencidas y próximos siete días y accesos operativos. Se comprobó filtro y visibilidad de la primera obligación en móvil. | Fundamentos aprobados. Mantener estados vacíos compactos y filtros legibles. |
| Obligaciones | Listado impago del mes y anteriores, búsqueda y filtros. Pruebas Node cubren el corte temporal y exclusión de pagadas. | Tabla y filas móviles renovadas. Consolidar controles y semántica visual con el resto del sistema. |
| Detalle y formularios | Detalle por rol y formularios con campos según categoría. Se creó una obligación en una sesión local aislada. | Refinamiento de composición, componentes y estados pendiente. Verificar todas las categorías y tamaños. |
| Pago manual | El asistente puede registrar fecha, medio y comprobante en almacenamiento local. Se registró un pago con imagen y se comprobó su desaparición del listado y aparición en reportes. | Formulario y panel requieren refinamiento. La prueba fue local, sin transacción bancaria. |
| Calendario | Navegación mensual, indicadores, selección de fecha y detalle de vencimientos. Verificado en 2.1.B en todos los tamaños. | Rediseñado en 2.1.A y 2.1.B. Pendiente de revisión visual. |
| Notificaciones (campana y `/avisos`) | Centro de notificaciones en la campana y vista completa en `/avisos`. Son avisos internos calculados con los datos; sin push ni estados de lectura. | Implementado en 2.1.B. Pendiente de revisión visual. |
| Préstamos | Resumen y cronograma completo desde `resumenPrestamo`, sin cambios de fórmulas. Indicadores comprobados contra los datos. | Rediseñado en 2.1.B. La lógica financiera queda pendiente de revisión por Codex. |
| Proveedores | Directorio, búsqueda, selección y obligaciones asociadas por ID o nombre. Gerente consulta y asistente puede editar. Comprobado en navegador. | Rediseñado en 2.1.B con navegación alterna directorio↔ficha en móvil. Pendiente de revisión visual. |
| Panorama | Gráfica de 12 meses por vencimiento, selección y desglose. Hay una distribución por categorías. Se comprobó carga en ambos temas y tamaños. | Verificar correspondencia exacta de barra, eje y valor, contraste oscuro y animación final. |
| Reportes | Selector personalizado con límite temporal y descarga PDF local. Se comprobó descarga y un pago manual en reporte. Vencimientos y pagos se agrupan según sus fechas respectivas. | PDF con encabezado y paginación básica. Faltan tablas profesionales, revisión de paginación y períodos vacíos. El correo es simulado y el envío automático real está pendiente. |
| Medios de pago | Medios ficticios, selección de activos, desactivación y predeterminado. Se comprobó estado sin activos y bloqueo de pagos simulados en verificaciones parciales. | Validar integralmente reactivación, estado vacío y animación de intercambio. El drawer y hoja inferior requieren revisión visual y de foco. La pasarela real está pendiente. |
| Configuración | Navegación interna, perfil local, apariencia, seguridad y vista previa de avisos. Se comprobó sincronización del tema con la cabecera. | Rediseñada en 2.1.B. Las notificaciones al dispositivo requieren integración efectiva. |
| Historial | Ruta de gerente con actividad local agrupada por fecha y filtro por perfil. | Revisar consistencia visual y cobertura de eventos frente a las reglas vigentes. |

## Verificaciones registradas

En la última validación del bloque de cinco módulos, `npm run build`, `node --test src/data/demoRules.test.js src/data/dashboard.test.js` y `git diff --check` terminaron correctamente. Se informaron cuatro pruebas Node y 40 combinaciones de módulo, rol, tema y tamaño sin desbordamiento horizontal ni excepciones de JavaScript. Además se comprobaron navegación mensual, fecha con vencimientos, filtro de avisos, cronograma, consulta y edición de proveedor según rol y sincronización del tema.

Estas verificaciones se realizaron antes del traspaso. No se ejecutaron pruebas nuevas durante esta actualización documental. Falta una validación integral de accesibilidad, animaciones, PDF y escenarios de error.

## Decisiones abiertas

La revisión de saldo, mora e intereses de préstamos queda para Codex. Los pagos reales, Web Push y correo automático requieren integración efectiva y verificación extremo a extremo. No hay autorización para asumir que existen ni para realizar pagos reales.
