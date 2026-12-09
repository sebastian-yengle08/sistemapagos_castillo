# Estado actual del frontend

Actualizado el 9 de diciembre de 2026 a partir del código de `feat/frontend-redesign` y las verificaciones registradas en esta conversación. La rama activa contiene una demostración local. Los estados visuales representan trabajo realizado y problemas comunicados por el usuario, no una aprobación final de cada módulo.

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
| Calendario | Navegación mensual, indicadores, selección de fecha y detalle de vencimientos. Verificados en navegador en el bloque de cinco módulos. | Conserva elementos del diseño anterior. Unificar composición con Dashboard y Obligaciones y revisar agenda móvil. |
| Avisos | Grupos por urgencia, filtros y acceso al detalle comprobados. Son avisos internos. | Hay información redundante con Obligaciones y Calendario. La propuesta de centro de notificaciones desde la campana espera aprobación. |
| Préstamos | Resumen y cuotas existentes, con cálculo de saldo y progreso. Se comprobó el acceso al cronograma de pendientes. | Mejorar la composición y verificar cronograma, importes y cuotas pagadas. El detalle actual prioriza cuotas pendientes. |
| Proveedores | Directorio, búsqueda, selección y obligaciones asociadas por ID o nombre. Gerente consulta y asistente puede editar. Comprobado en navegador. | Mejorar transición y navegación entre directorio y ficha en móvil. |
| Panorama | Gráfica de 12 meses por vencimiento, selección y desglose. Hay una distribución por categorías. Se comprobó carga en ambos temas y tamaños. | Verificar correspondencia exacta de barra, eje y valor, contraste oscuro y animación final. |
| Reportes | Selector personalizado con límite temporal y descarga PDF local. Se comprobó descarga y un pago manual en reporte. Vencimientos y pagos se agrupan según sus fechas respectivas. | PDF con encabezado y paginación básica. Faltan tablas profesionales, revisión de paginación y períodos vacíos. El correo es simulado y el envío automático real está pendiente. |
| Medios de pago | Medios ficticios, selección de activos, desactivación y predeterminado. Se comprobó estado sin activos y bloqueo de pagos simulados en verificaciones parciales. | Validar integralmente reactivación, estado vacío y animación de intercambio. El drawer y hoja inferior requieren revisión visual y de foco. La pasarela real está pendiente. |
| Configuración | Navegación interna, perfil local, apariencia, seguridad y vista previa de avisos. Se comprobó sincronización del tema con la cabecera. | Acercar la experiencia móvil a la referencia premium. Las notificaciones al dispositivo requieren integración efectiva. |
| Historial | Ruta de gerente con actividad local agrupada por fecha y filtro por perfil. | Revisar consistencia visual y cobertura de eventos frente a las reglas vigentes. |

## Verificaciones registradas

En la última validación del bloque de cinco módulos, `npm run build`, `node --test src/data/demoRules.test.js src/data/dashboard.test.js` y `git diff --check` terminaron correctamente. Se informaron cuatro pruebas Node y 40 combinaciones de módulo, rol, tema y tamaño sin desbordamiento horizontal ni excepciones de JavaScript. Además se comprobaron navegación mensual, fecha con vencimientos, filtro de avisos, cronograma, consulta y edición de proveedor según rol y sincronización del tema.

Estas verificaciones se realizaron antes del traspaso. No se ejecutaron pruebas nuevas durante esta actualización documental. Falta una validación integral de accesibilidad, animaciones, PDF y escenarios de error.

## Decisiones abiertas

La posible sustitución de Avisos por un centro de notificaciones desde la campana requiere aprobación explícita. Los pagos reales, Web Push y correo automático requieren integración efectiva y verificación extremo a extremo. No hay autorización para asumir que existen ni para realizar pagos reales.
