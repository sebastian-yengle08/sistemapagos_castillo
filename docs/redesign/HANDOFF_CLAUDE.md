# Traspaso a Claude

## Objetivo

Ejecutar la **etapa 2.1 de consolidación del sistema de diseño y refinamiento final del frontend**. Consultar primero `PROMPT_MAESTRO.md`, `ESTADO_ACTUAL.md` y las imágenes y vídeos de `referencias/`. Usar el estado actual y las evidencias existentes para evitar repetir inspecciones completas.

Crear una rama independiente desde `feat/frontend-redesign` después de verificar el estado del árbol y preservar cambios locales. La documentación de rediseño puede aparecer sin seguimiento. Comprobar qué cambios forman parte de la base antes de crear la rama y no sobrescribir trabajo de otros integrantes.

## Prioridades

1. Consolidar componentes y tokens reutilizables para encabezados, tarjetas, botones, selectores, formularios, estados y animaciones.
2. Unificar jerarquía tipográfica, márgenes, anchos de contenido y estructuras visuales.
3. Adaptar Calendario y los módulos que conservan estética anterior a la identidad aprobada.
4. Refinar cronograma y composición de Préstamos, navegación móvil de Proveedores, Configuración premium, formularios y detalles de obligaciones, y las verificaciones pendientes de Panorama, Reportes y Medios de pago.
5. Validar ambos temas, roles y tamaños de escritorio y móvil. Comprobar movimiento reducido y animaciones sin bloquear acciones.
6. Corregir regresiones preservando reglas financieras y datos existentes.

La propuesta de llevar Avisos a la campana requiere aprobación previa del usuario. La implementación actual de Avisos debe permanecer accesible hasta esa decisión.

## Límites y datos reales

Conservar la identidad azul, el modo claro y oscuro, el login, los dashboards y las animaciones aprobadas. Reutilizar componentes existentes y evitar dependencias innecesarias. El gerente supervisa y administra. El asistente registra obligaciones y ejecuta las operaciones autorizadas.

La aplicación actual opera en demostración local con PIN y almacenamiento del navegador. El pago directo, los medios ficticios, el correo y las notificaciones al dispositivo no acreditan integraciones reales. El registro manual guarda un comprobante local en esta configuración. No ejecutar pagos reales, no capturar ni almacenar CVV, no modificar el PoC de Mercado Pago y no conectar credenciales o datos de producción.

## Puntos de entrada

- `src/App.jsx` contiene rutas y restricciones de vista. `src/components/Layout.jsx` contiene navegación.
- `src/data/store.js`, `src/data/demoRules.js`, `src/data/dashboard.js` y `src/utils/fechas.js` contienen reglas locales y cálculos. `src/data/persistencia.js` mantiene la nube desactivada.
- `src/components/ui.jsx`, `src/index.css` y `src/pages/operaciones.css` reúnen componentes y estilos actuales. Los módulos operativos viven en `src/pages/`.
- El generador y la vista de reportes, medios, Panorama y proveedores están en `src/pages/AdministracionDemoPages.jsx`. Conservar la distinción entre vencimiento y fecha efectiva de pago.
- `src/components/RegistrarPagoModal.jsx` implementa el registro manual. La infraestructura de notificaciones y correo real está pendiente.

## Verificación

Usar `npm run dev` con datos de demostración aislados. Ejecutar `npm run build`, `node --test src/data/demoRules.test.js src/data/dashboard.test.js` y `git diff --check`. Añadir pruebas focalizadas cuando una regla crítica cambie. Comprobar con navegador los flujos afectados por rol, los estados vacíos y de error, los paneles con teclado y foco, y las vistas móvil y escritorio en ambos temas.

Las últimas verificaciones registradas se detallan en `ESTADO_ACTUAL.md`. No presentarlas como pruebas de una revisión posterior. Pedir autorización antes de commit, push, merge o despliegue.
