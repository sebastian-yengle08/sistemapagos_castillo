
## Decisiones aprobadas para 2.1.C.1

Estados de obligación: vencida roja, pagada verde, pendiente gris y vence pronto ámbar (hoy y tres días siguientes, zona America/Lima). Las transacciones conservan sus estados técnicos. Los indicadores priorizan obligaciones y el selector de calendario mantiene flechas y Hoy; en escritorio es un panel anclado y en móvil una hoja. En medios de pago, predeterminado usa azul de marca, activar azul secundario y desactivar rojo suave. Sin cambios de modelo ni fórmulas.

# PAGOS CASTILLO — REDISEÑO INTEGRAL DEL FRONTEND

> **Actualización para el traspaso, 9 de diciembre de 2026.** Este documento conserva la especificación original. Las secciones siguientes describen requisitos y objetivos, mientras que [ESTADO_ACTUAL.md](./ESTADO_ACTUAL.md) registra el estado observado, [INDICE_VISUAL.md](./INDICE_VISUAL.md) organiza las referencias y evidencias, y [HANDOFF_CLAUDE.md](./HANDOFF_CLAUDE.md) define la continuación. La implementación actual es una demostración local y no constituye una integración financiera real.

## Estado y decisiones para la continuación

La etapa 1.1 recibió aprobación visual de los fundamentos, el login, los dashboards, la identidad azul, los temas y el movimiento. Se implementaron pantallas de la etapa 2 y el bloque de cinco módulos recibió una revisión funcional y visual acotada. El rediseño integral continúa abierto y requiere consolidación.

**Implementado y verificado en demostración local.** Acceso con PIN por perfil, navegación, preferencias de tema, dashboards, filtro de obligaciones impagas, creación de una obligación y registro manual con imagen de comprobante. En un recorrido local se comprobó que la obligación pagada desaparece del listado y aparece en el reporte. Los cinco módulos Calendario, Avisos, Préstamos, Proveedores y Configuración cargaron en escritorio y móvil con ambos roles y temas. Se verificaron las interacciones descritas en el estado actual. Estas comprobaciones no prueban autorización del servidor ni funcionamiento con datos reales.

**Implementado parcialmente.** Hay filtros y detalle de obligaciones, formularios dinámicos, paneles, Panorama de 12 meses, selector de período, descarga PDF local y administración de medios ficticios. El PDF aún requiere tablas profesionales y revisión de paginación. Las barras y la escala de Panorama requieren comprobación exacta. Medios de pago requiere validación integral de animación, desactivación, reactivación y estado vacío. El acabado visual de los módulos restantes requiere refinamiento.

**Pendiente.** Consolidar encabezados, tarjetas, botones, selectores, formularios, estados y animaciones compartidos. Unificar tamaños tipográficos, pesos, márgenes y anchos. Acercar Calendario, Préstamos y Configuración a las referencias aprobadas, mejorar la navegación móvil de Proveedores y refinar formularios y detalles de obligaciones.

**Simulaciones e integraciones pendientes.** La persistencia activa está aislada en el navegador. Los medios y el pago directo son ficticios. Las notificaciones al dispositivo y el envío automático mensual de reportes requieren infraestructura real. El envío mostrado en la interfaz es simulado. Las políticas y autenticación de servidor deben revisarse antes de conectar datos reales.

**Dirección aprobada.** Mantener azul como identidad principal, superficies claras perladas, modo oscuro, estética fintech, movilidad y animaciones de escritorio y móvil. La jerarquía de referencias es el dashboard claro de Pagos Castillo, Flownex para profundidad oscura, dashboard funcional para contenido, configuración y tarjetas móviles para experiencia móvil, login dividido y vídeos para movimiento. Los requisitos funcionales originales prevalecen ante contradicciones visuales.

**Propuesta pendiente de aprobación.** Avisos repite información de Obligaciones y Calendario. Se propone convertirlo en un centro de notificaciones accesible desde la campana. Mantener la implementación actual hasta que el usuario apruebe expresamente el cambio de navegación y alcance.

**Siguiente alcance propuesto.** La etapa 2.1 consolida el sistema de diseño y refina el frontend. No sustituye la etapa 3 de validación final ni autoriza integraciones, despliegue o pagos reales.

## Decisiones aprobadas para la etapa 2.1 (9 de diciembre de 2026)

El usuario aprobó el diagnóstico y el plan de la etapa 2.1 con estas decisiones. Prevalecen sobre cualquier indicación anterior que las contradiga.

1. **Azul de marca.** `#0866F5` es el color principal. Se consolidan los tokens de marca, superficies, textos, bordes y estados semánticos en ambos temas, respetando la paleta complementaria de la sección 6. Se elimina `#1f4e8c` como color primario. Los colores particulares de gradientes, ilustraciones y efectos decorativos pueden conservarse cuando estén justificados.
2. **Tipografía.** Manrope para encabezados, títulos e indicadores financieros. Inter para textos, tablas, formularios y navegación. Las fuentes se cargan localmente en WOFF2. Se define una escala tipográfica consistente y responsive, sin tamaños arbitrarios ni encabezados excesivos.
3. **Dependencias.** CSS para transiciones y animaciones sencillas. Se autoriza Motion for React cuando sea necesario para las animaciones premium de las referencias (tarjetas apiladas, transiciones entre vistas, paneles). Se autoriza Recharts si mejora la precisión, interactividad, accesibilidad y adaptación responsive de Panorama. No se añaden dependencias sin una necesidad concreta, pero tampoco se simplifican las animaciones aprobadas solo para evitarlas. Las animaciones son prioridad en escritorio y móvil.
4. **Avisos.** Se traslada a un centro de notificaciones accesible desde la campana del encabezado y se elimina su acceso independiente del menú lateral. En escritorio funciona como panel desplegable y en móvil como panel inferior animado. Conserva el acceso al detalle de las obligaciones y permite consultar las notificaciones completas. Obligaciones gestiona y consulta deudas, Calendario planifica vencimientos y Notificaciones comunica eventos y alertas. Este centro visual no es la integración push real, que corresponde a Codex: no se simulan entregas ni se inventan estados de lectura persistentes.
5. **Consistencia.** Dashboard y Obligaciones son la referencia de la estética implementada, complementada por las referencias originales. Se unifican encabezados, tipografía, espaciado, componentes y animaciones en todos los módulos. Se reutilizan los componentes de `ui.jsx` antes de crear otros. Tailwind y CSS pueden coexistir con un sistema coherente; se eliminan duplicaciones comprobadas, no estilos necesarios, y no se hace una migración masiva por motivos solo arquitectónicos.

### Fases de la etapa 2.1

- **2.1.A — Sistema de diseño.** Tokens, fuentes, escala tipográfica, componentes compartidos y criterios de animación, aplicados primero a Dashboard, Obligaciones y Calendario. Se presentan evidencias visuales y se espera aprobación antes de continuar.
- **2.1.B — Consolidación de módulos.** Calendario (composición completa), Avisos como centro de notificaciones, Préstamos (composición, indicadores y cronograma), Proveedores (directorio y navegación móvil) y Configuración (referencias premium).
- **2.1.C — Refinamiento funcional.** Formularios y detalles de obligaciones, pago manual y comprobantes, Panorama (importes, barras, ejes y selección), Reportes (PDF con tablas, identidad y paginación) y Medios de pago (animaciones, activas, desactivación, reactivación y estados vacíos).
- **2.1.D — Validación.** Pruebas disponibles, ambos roles y temas, movimiento reducido y los tamaños de la sección 36, sin regresiones, desbordamientos ni errores de consola.

### Aprobación de 2.1.A y decisiones de 2.1.B (9 de diciembre de 2026)

La fase 2.1.A quedó aprobada: Pendiente en gris neutro, Vence hoy en ámbar, Vencido en rojo, botones con esquinas de 12 px, contadores del Calendario en cantidades, Manrope e Inter locales, tokens y componentes compartidos, y CSS para las animaciones actuales. Motion for React y Recharts siguen autorizados ante una necesidad concreta. Correcciones menores: reducir los antetítulos de páginas internas, compactar los filtros móviles de Obligaciones, no rediseñar otra vez el Dashboard, tomar la hoja inferior móvil del Calendario como referencia de paneles y asegurar que la navegación inferior fija no tape los últimos elementos.

1. **Centro de notificaciones.** Panel anclado bajo la campana en escritorio; panel inferior animado de máximo 70 % de la altura disponible en móvil, con desplazamiento interno. `/avisos` se mantiene como vista completa desde «Ver todas» y sale del menú lateral y de «Más». La insignia cuenta, sin duplicar, las obligaciones impagas vencidas, que vencen hoy y que vencen en los próximos 3 días, y se actualiza cuando cambian los estados. Sin estados de lectura persistentes ni infraestructura push.
2. **Préstamos.** No se añaden campos ni se modifica el modelo de datos, `store.js` ni el esquema de Supabase. Con los datos existentes se muestran saldo pendiente de cuotas, importe pagado, total programado, progreso de pago, cuotas pagadas y pendientes, próxima cuota y cronograma, diferenciando cuotas pagadas, pendientes y vencidas. No se usa «amortización del capital» porque los datos no separan capital e intereses, ni se inventan indicadores.
3. **Mora e intereses.** No se modifican las fórmulas. Se documenta cómo se calculan saldo, intereses y mora (funciones y archivos), sin sumar intereses automáticamente para evitar doble contabilización. Si el saldo solo representa cuotas pendientes, la etiqueta lo dice explícitamente. La revisión de la lógica financiera queda pendiente para Codex.
4. **Calendario, Proveedores y Configuración.** Se aprueban las propuestas de rediseño con estética premium, animaciones y experiencia móvil cuidadas, sin limitarse a colores y tipografía.
5. **Validación.** Además del plan de pruebas, comprobar que las notificaciones excluyen obligaciones pagadas, que los permisos por rol se mantienen y que los indicadores de préstamos corresponden a los datos reales.

La fase 2.1.B se ejecuta completa sin aprobación entre bloques, salvo un problema que exija cambiar reglas de negocio, modelo de datos o alcance, y se detiene antes de 2.1.C.

**Aprobación de 2.1.B (9 de diciembre de 2026).** El usuario aprobó la fase 2.1.B tras revisar sus evidencias. No se inicia 2.1.C sin nuevas instrucciones. La revisión de la lógica financiera de préstamos (saldo, mora e intereses) queda para Codex. Publicada en `feat/frontend-polish` (commit `b708465`). Sin merge ni PR. Próximo paso decidido por el usuario: pendiente.

### Restricciones de la etapa 2.1

Trabajar solo en `feat/frontend-polish`, que se actualiza desde `feat/frontend-redesign` sin subir cambios a esa rama. No reconstruir desde cero, no alterar los requisitos del profesor, no modificar la integración financiera, el PoC de Mercado Pago, la infraestructura push ni el envío automático de reportes. El gerente supervisa y administra; el asistente opera. No introducir datos ficticios para ocultar errores, no hacer cambios destructivos, no tocar `main` y no hacer merge sin aprobación. Al cerrar cada fase se presenta un resumen de cambios, evidencias, pruebas y pendientes, y se actualizan `ESTADO_ACTUAL.md` e `INDICE_VISUAL.md`.

## 1. Rol y objetivo principal

Actúa como Tech Lead, Senior Frontend Engineer, Product Designer especializado en fintech y Motion Designer.

Tu misión es ejecutar un rediseño integral del sistema web Pagos Castillo, transformándolo en un producto financiero moderno, profesional, elegante, dinámico y con identidad visual propia.

No quiero un rediseño superficial que únicamente modifique colores, tipografías, bordes o sombras sobre la interfaz existente.

Quiero una reconstrucción visual profunda que conserve la lógica de negocio válida, las funcionalidades existentes y la integración con Supabase.

El resultado debe sentirse como un producto fintech comercial diseñado por un equipo profesional, no como un dashboard genérico generado por inteligencia artificial.

La prioridad actual es finalizar el frontend y dejar preparadas las interfaces necesarias para integrar posteriormente la pasarela de pagos real.

---

## 2. Contexto del proyecto

Pagos Castillo es un sistema web de gestión de obligaciones financieras utilizado por dos tipos de usuarios:

- Gerente: supervisión, administración, análisis y control financiero.
- Asistente: ejecución de operaciones, registro de obligaciones y realización de pagos.

El sistema administra obligaciones correspondientes a:

- Servicios.
- Proveedores.
- Impuestos.
- Préstamos.

El proyecto tiene una fecha de entrega próxima. Por lo tanto, evita la sobreingeniería, las migraciones tecnológicas innecesarias y las funcionalidades que no aporten valor al alcance aprobado.

Antes de modificar archivos, inspecciona el repositorio, identifica su arquitectura, dependencias, componentes, funcionalidades, esquema de datos y mecanismos de autenticación.

No presupongas que una funcionalidad está implementada simplemente porque existe una pantalla relacionada.

---

## 3. Orquestación de agentes

Si la configuración disponible permite delegar tareas, utiliza los agentes existentes de forma eficiente.

### Tech Lead

Responsable de:

- Inspeccionar el repositorio.
- Definir la estrategia de implementación.
- Coordinar las delegaciones.
- Evitar conflictos entre agentes.
- Mantener la coherencia arquitectónica.
- Validar el resultado final.

### Explorer

Responsable de:

- Analizar la arquitectura actual.
- Identificar componentes reutilizables.
- Revisar las funcionalidades existentes.
- Detectar restricciones técnicas y posibles regresiones.
- Identificar las dependencias realmente necesarias.

Debe realizar inicialmente tareas de lectura y análisis.

### UI/UX Designer

Responsable de:

- Traducir las referencias visuales en un sistema de diseño consistente.
- Definir composiciones de escritorio y móvil.
- Revisar jerarquía, espaciado, tipografía y accesibilidad.
- Supervisar la identidad visual.
- Evaluar las capturas finales del navegador.

### Developer

Responsable de:

- Implementar el sistema de diseño.
- Reconstruir las interfaces.
- Integrar las animaciones.
- Conservar la lógica de negocio.
- Implementar estados interactivos y responsivos.
- Ejecutar pruebas y corregir regresiones.

No delegues tareas triviales ni generes múltiples agentes que modifiquen simultáneamente los mismos archivos.

Evita exploraciones repetitivas y revisiones redundantes. Optimiza el consumo de tokens y el tiempo de ejecución.

---

## 4. Requerimientos obligatorios del profesor

El rediseño debe respetar estrictamente los siguientes requerimientos:

1. Mostrar por defecto únicamente las obligaciones impagas correspondientes al mes actual y las obligaciones impagas de meses anteriores.

2. Las obligaciones pagadas no deben permanecer en el listado operativo principal. Su detalle debe consultarse mediante los reportes mensuales.

3. Permitir que el asistente registre manualmente un pago y adjunte su comprobante.

4. Permitir que el asistente realice pagos directamente desde el sistema a los proveedores mediante medios de pago previamente autorizados por el gerente.

5. Permitir que el gerente configure y administre los medios de pago.

6. Enviar notificaciones al dispositivo el día del vencimiento de una obligación, incluso cuando el usuario no tenga abierta la aplicación, sujeto a la compatibilidad y permisos del dispositivo.

7. Mostrar al gerente una gráfica dinámica del total de obligaciones correspondientes a cada mes de los últimos 12 meses.

8. Permitir seleccionar un mes de la gráfica y consultar su detalle financiero.

9. Generar un reporte mensual en PDF de las obligaciones pagadas y enviarlo automáticamente por correo electrónico al gerente.

No sustituir estos requerimientos por funcionalidades visualmente similares que no cumplan el comportamiento solicitado.

---

## 5. Separación estricta de roles

### Gerente

El gerente tiene un rol administrativo y de supervisión.

Puede:

- Consultar el dashboard financiero.
- Consultar obligaciones y sus estados.
- Consultar proveedores.
- Consultar préstamos y cuotas.
- Consultar el panorama financiero anual.
- Consultar el detalle financiero mensual.
- Consultar, descargar y administrar reportes.
- Configurar el envío automático de reportes.
- Registrar y desvincular medios de pago.
- Autorizar medios de pago para el asistente.
- Seleccionar una tarjeta predeterminada.
- Administrar usuarios y permisos dentro del alcance existente.
- Recibir notificaciones.
- Administrar sus preferencias personales.

No puede:

- Registrar obligaciones.
- Editar obligaciones operativas.
- Registrar pagos manuales.
- Ejecutar pagos directos.
- Utilizar las tarjetas para ejecutar pagos desde el sistema.
- Gestionar operativamente proveedores.
- Registrar o modificar préstamos y cuotas.

El gerente no es un operador. Su interfaz debe estar diseñada para supervisar el estado financiero de la empresa.

### Asistente

El asistente tiene un rol operativo.

Puede:

- Consultar su dashboard operativo.
- Consultar obligaciones.
- Registrar y editar obligaciones.
- Gestionar proveedores.
- Registrar pagos manuales con comprobantes.
- Ejecutar pagos directos mediante medios autorizados.
- Gestionar préstamos y cuotas.
- Recibir notificaciones.
- Administrar sus preferencias personales.

No puede:

- Registrar tarjetas bancarias.
- Desvincular tarjetas.
- Autorizar medios de pago.
- Administrar usuarios.
- Modificar permisos.
- Acceder al panorama financiero exclusivo del gerente.
- Administrar los reportes financieros del gerente.

No añadir un rol de proveedor ni un tercer rol administrativo.

Los permisos deben aplicarse tanto en la interfaz como en el backend. No considerar que ocultar botones equivale a implementar autorización.

---

## 6. Dirección artística

### Concepto

Fintech premium, tecnológica, moderna, limpia y profesional.

Inspirarse en la calidad visual y experiencia de productos financieros como Mercury, Revolut, N26 y la referencia de Flownex proporcionada.

No copiar literalmente sus interfaces ni utilizar sus identidades comerciales.

Crear una identidad propia para Pagos Castillo.

### Paleta principal

- Azul eléctrico: #0866F5.
- Azul profundo: #102A56.
- Azul luminoso: #479FFF.
- Fondo claro: #EDF3FC.
- Superficies: #FFFFFF.
- Texto principal: #101C35.
- Texto secundario: #74849D.
- Bordes: #E1E8F3.
- Confirmación: #16815C.
- Advertencia: tonos ámbar accesibles.
- Error y vencimiento: #D44C56.

El azul es el color de identidad principal.

No utilizar verde, morado o violeta como colores predominantes de la marca.

Los colores semánticos deben utilizarse únicamente cuando tengan un significado funcional.

### Modo claro

Debe ser el tema principal y predeterminado.

Características:

- Blancos perlados.
- Grises fríos.
- Reflejos azul cobalto.
- Profundidad visual localizada.
- Sombras suaves.
- Contraste adecuado.
- Superficies limpias.
- Degradados estratégicos, no indiscriminados.

### Modo oscuro

Debe mantenerse como alternativa.

Utilizar:

- Fondos azul oscuro cercanos al negro.
- Superficies azul marino.
- Acentos azules luminosos.
- Contraste accesible.
- Iluminación ambiental sutil.

No limitarse a invertir los colores del tema claro.

### Tipografía

Utilizar preferentemente:

- Manrope: encabezados, cifras financieras e indicadores.
- Inter: textos, tablas, formularios y elementos operativos.

Aplicar cifras tabulares en importes financieros cuando corresponda.

Evitar tipografías genéricas, tamaños inconsistentes y textos excesivamente pequeños en dispositivos móviles.

### Identidad de marca

Diseñar un logotipo vectorial personalizado inspirado en un castillo.

El símbolo debe transmitir:

- Seguridad.
- Estabilidad.
- Protección.
- Control financiero.
- Modernidad.

Debe funcionar en:

- Login.
- Sidebar.
- Navegación móvil.
- Favicon.
- Icono PWA.
- Reportes PDF.
- Temas claro y oscuro.

No utilizar únicamente un icono genérico de castillo de una librería como logotipo definitivo.

---

## 7. Sistema de diseño y componentes

Crear un sistema visual reutilizable mediante tokens de diseño.

Definir:

- Colores.
- Tipografía.
- Espaciado.
- Radios.
- Sombras.
- Elevaciones.
- Estados interactivos.
- Duraciones de animación.
- Curvas de movimiento.
- Breakpoints.
- Estilos de formularios.
- Estilos de tablas.
- Estilos de gráficas.

Construir o adaptar componentes reutilizables para:

- Botones.
- Inputs.
- Selectores.
- Tablas.
- Tarjetas financieras.
- Indicadores.
- Tooltips.
- Drawers.
- Modales.
- Bottom sheets.
- Toasts.
- Skeletons.
- Estados vacíos.
- Confirmaciones.
- Mensajes de error.
- Navegación.
- Gráficas.

No crear una arquitectura de componentes innecesariamente compleja.

Evitar que todas las secciones estén encerradas dentro de tarjetas idénticas. Utilizar diferentes composiciones según la importancia y naturaleza de la información.

---

# BLOQUE 1 — EXPERIENCIA PRINCIPAL

## 8. Login

Rediseñar completamente la pantalla de inicio de sesión.

En escritorio:

- Composición dividida en dos zonas.
- Una zona destinada al formulario.
- Una zona visual con identidad de marca.
- Elemento tridimensional azul inspirado en geometría, protección o arquitectura.
- Movimiento flotante elegante.
- Iluminación ambiental.
- Transiciones suaves.
- Formulario limpio y funcional.

La figura tridimensional debe aportar personalidad, no interferir con el formulario.

En móvil:

- Composición específica para pantallas pequeñas.
- Identidad de marca visible.
- Formulario protagonista.
- Elemento visual adaptado y optimizado.
- Compatibilidad con el teclado virtual.
- Sin desplazamientos horizontales.

Mantener la autenticación existente o identificar sus limitaciones reales.

No simular autenticaciones exitosas.

---

## 9. Navegación principal

### Escritorio

Implementar una barra lateral expandible y colapsable.

Características:

- Logotipo personalizado.
- Iconografía consistente.
- Indicador animado de sección activa.
- Tooltips en modo colapsado.
- Transición fluida al expandirse.
- Navegación adaptada al rol.
- Acceso al perfil y configuración.
- Acceso a notificaciones.
- Cierre de sesión.

Mantener una cabecera superior ligera con los elementos realmente útiles.

No utilizar una navegación superior excesivamente extensa.

### Móvil

Implementar una navegación inferior flotante inspirada en aplicaciones financieras premium.

Características:

- Iconos claros.
- Indicador activo animado.
- Áreas táctiles amplias.
- Respeto de las safe areas del dispositivo.
- Menú adicional para funcionalidades secundarias.
- Navegación diferenciada por rol.

No reducir simplemente el sidebar de escritorio.

---

## 10. Dashboard del gerente

Debe ser la pantalla visualmente más representativa del producto.

Utilizar como referencia principal el dashboard fintech azul en modo claro proporcionado.

### Composición

- Encabezado personalizado y fecha actual.
- Tarjeta financiera protagonista.
- Importe total pendiente.
- Elemento tridimensional azul localizado.
- Indicadores de obligaciones vencidas.
- Obligaciones próximas a vencer.
- Resumen financiero.
- Gráfica de evolución mensual.
- Obligaciones que requieren atención.
- Distribución por categorías.
- Accesos a panorama financiero y reportes.

### Restricciones

No mostrar:

- Saldo bancario disponible si el sistema no tiene acceso real a esa información.
- Ingresos ficticios.
- Ganancias inventadas.
- Asistentes de inteligencia artificial inexistentes.
- Métricas financieras sin respaldo.
- Botones para registrar obligaciones.
- Botones para ejecutar pagos.
- Acciones operativas exclusivas del asistente.

### Animaciones

- Aparición escalonada de elementos.
- Contadores financieros progresivos.
- Figura tridimensional con movimiento sutil.
- Gráficas con trazado animado.
- Hover elegante en componentes interactivos.
- Transiciones entre estados de información.

El dashboard debe tener personalidad tanto en escritorio como en móvil.

---

## 11. Dashboard del asistente

Debe tener una orientación operativa.

Priorizar:

- Obligaciones pendientes.
- Obligaciones que vencen hoy.
- Obligaciones vencidas.
- Próximos vencimientos.
- Acceso rápido para registrar obligaciones.
- Acceso al flujo de pago.
- Acceso a proveedores.
- Acceso a préstamos y cuotas.

No replicar exactamente el dashboard del gerente.

El asistente debe poder identificar rápidamente qué necesita pagar y ejecutar la operación con el menor número razonable de pasos.

Utilizar una composición visual consistente con la identidad fintech, pero con mayor densidad operativa.

---

# BLOQUE 2 — GESTIÓN OPERATIVA

## 12. Listado de obligaciones

En escritorio, utilizar una tabla moderna, legible y funcional.

Incluir:

- Concepto.
- Categoría.
- Beneficiario.
- Importe.
- Fecha de vencimiento.
- Estado.
- Acciones permitidas según el rol.

Incorporar:

- Búsqueda.
- Filtros por categoría.
- Filtros por estado.
- Filtros por fecha cuando correspondan.
- Ordenamiento.
- Indicadores de vencimiento.
- Estados vacíos.
- Skeletons de carga.

Por defecto, mostrar únicamente las obligaciones impagas del mes actual y las impagas de meses anteriores.

No mostrar obligaciones pagadas en el listado operativo.

En móvil, transformar las filas en elementos financieros compactos, con jerarquía visual clara y acceso rápido al detalle.

Evitar tablas de escritorio comprimidas horizontalmente.

---

## 13. Detalle de obligación

Implementar un drawer lateral animado en escritorio.

Debe mostrar:

- Concepto.
- Categoría.
- Beneficiario.
- Importe.
- Fecha de vencimiento.
- Estado.
- Información adicional correspondiente a la categoría.
- Acciones permitidas por rol.

En móvil, utilizar un bottom sheet o pantalla de detalle según la cantidad de información.

El gerente tendrá acceso de consulta.

El asistente tendrá acceso a las acciones operativas autorizadas.

---

## 14. Registro y edición de obligaciones

Crear formularios dinámicos según la categoría seleccionada:

- Servicios.
- Proveedores.
- Impuestos.
- Préstamos.

Mostrar únicamente los campos relevantes para cada categoría.

Características:

- Validación inmediata.
- Mensajes de error claros.
- Transiciones suaves al cambiar de categoría.
- Prevención de envíos duplicados.
- Estados de procesamiento.
- Confirmación real de guardado.
- Adaptación a dispositivos móviles.

No modificar arbitrariamente el modelo de datos existente.

Identificar y documentar cualquier cambio de esquema realmente necesario.

---

## 15. Directorio de proveedores

Crear una interfaz de proveedores consistente con el resto del sistema.

Incluir, según los datos disponibles:

- Nombre o razón social.
- Documento de identificación.
- Información de contacto.
- Obligaciones pendientes.
- Importe pendiente.
- Información necesaria para el pago.

Implementar búsqueda y acceso a la ficha del proveedor.

El gerente puede consultar proveedores.

El asistente puede gestionarlos.

No crear cuentas de acceso al sistema para proveedores.

No mostrar datos bancarios sensibles innecesariamente.

---

## 16. Registro manual de pago

Crear un flujo claro para registrar pagos realizados externamente.

Debe incluir:

- Obligación seleccionada.
- Importe correspondiente.
- Fecha efectiva del pago.
- Medio de pago.
- Referencia de operación cuando corresponda.
- Carga del comprobante.
- Vista previa del archivo.
- Confirmación final.

Validar el archivo y los datos antes del envío.

Actualizar el estado de la obligación únicamente cuando la operación se haya guardado correctamente.

Mostrar confirmaciones animadas basadas en respuestas reales del backend.

El registro manual de pagos es exclusivo del asistente.

---

## 17. Flujo de pago directo

Diseñar una experiencia de pago financiero premium.

Secuencia:

1. Seleccionar una obligación correspondiente a un proveedor.
2. Consultar el importe y beneficiario.
3. Seleccionar un medio de pago autorizado.
4. Mostrar el resumen de la operación.
5. Solicitar el CVV mediante el componente seguro de la pasarela si corresponde.
6. Confirmar explícitamente la operación.
7. Mostrar el estado de procesamiento.
8. Mostrar el resultado real.
9. Actualizar la obligación cuando exista confirmación verificable del pago.

Diseñar estados para:

- Medio de pago no disponible.
- Procesamiento.
- Pago pendiente.
- Pago aprobado.
- Pago rechazado.
- Resultado incierto.
- Error de conexión.

Utilizar animaciones elegantes para las transiciones y confirmaciones.

No marcar una obligación como pagada por una animación, temporizador o respuesta ficticia.

No almacenar CVV, números completos de tarjeta ni credenciales financieras en Supabase, localStorage, sessionStorage, logs o archivos del proyecto.

La tokenización y captura de información sensible deben depender del SDK autorizado de la pasarela.

La posibilidad de reutilizar tarjetas y ejecutar pagos a vendedores externos sigue pendiente de validación técnica.

En esta fase:

- Preparar la interfaz.
- Definir contratos de integración mínimos.
- Reutilizar las capacidades existentes que sean seguras.
- Mantener deshabilitada la ejecución real cuando la integración no esté disponible.
- Permitir demostraciones simuladas únicamente en un entorno explícitamente identificado como demostración.

No inventar una integración funcional con Mercado Pago.

No realizar pagos reales durante la implementación o las pruebas.

---

## 18. Préstamos y cuotas

Rediseñar la gestión de préstamos mediante:

- Resumen del préstamo.
- Importe total.
- Importe pagado.
- Importe pendiente.
- Progreso visual.
- Número de cuotas.
- Calendario de vencimientos.
- Próxima cuota.
- Estado de cada cuota.

Utilizar barras de progreso animadas y una representación clara del calendario.

El gerente tendrá acceso de consulta.

El asistente podrá gestionar los préstamos y cuotas dentro de las capacidades existentes.

Evitar duplicar importes al consolidar obligaciones y préstamos.

---

# BLOQUE 3 — CONTROL FINANCIERO

## 19. Panorama financiero

Crear una pantalla exclusiva del gerente.

La gráfica debe ser el elemento protagonista.

Mostrar:

- Total de obligaciones generadas durante el período.
- Gráfica de los últimos 12 meses.
- Importes expresados en soles.
- Etiquetas mensuales.
- Tooltip interactivo.
- Selección de mes mediante clic o toque.
- Detalle financiero del mes seleccionado.

Permitir alternar entre gráfica de líneas y barras.

La gráfica debe utilizar datos reales.

No utilizar valores aleatorios ni curvas que distorsionen los datos financieros.

Los meses sin obligaciones deben representarse correctamente.

El período debe calcularse dinámicamente, incluyendo cambios de año.

---

## 20. Detalle financiero mensual

Al seleccionar un mes, actualizar dinámicamente:

- Total de obligaciones correspondientes al mes.
- Importe pagado de dichas obligaciones.
- Importe pendiente.
- Distribución financiera.
- Obligaciones pendientes correspondientes al mes.

Diferenciar claramente:

- Fecha de vencimiento o período de la obligación.
- Fecha efectiva del pago.

Una obligación correspondiente a septiembre que se paga en diciembre debe contabilizarse como obligación de septiembre y como desembolso efectuado en diciembre.

Evitar duplicidades.

El detalle individual de las obligaciones pagadas debe consultarse mediante el reporte mensual, respetando el requerimiento del profesor.

---

## 21. Reportes mensuales

Crear un módulo exclusivo del gerente.

Debe permitir:

- Consultar reportes por período.
- Visualizar el último reporte.
- Consultar el estado de generación.
- Consultar el estado de envío.
- Visualizar el PDF.
- Descargar el PDF.
- Reenviar el reporte.
- Reintentar envíos fallidos.
- Generar reportes cuando corresponda.

Los estados deben reflejar operaciones reales.

No mostrar un correo como enviado si el backend no ha confirmado el envío.

Si el servicio de correo todavía no está integrado, mostrar un estado explícito de funcionalidad pendiente o no configurada.

---

## 22. Diseño del PDF mensual

El reporte debe utilizar la identidad visual de Pagos Castillo.

Incluir:

- Logotipo.
- Período.
- Fecha de generación.
- Total de pagos efectuados durante el mes.
- Cantidad de obligaciones liquidadas.
- Detalle de pagos.
- Concepto.
- Categoría.
- Beneficiario.
- Fecha de vencimiento.
- Fecha efectiva de pago.
- Importe.
- Medio de pago.
- Referencia o comprobante.
- Total consolidado.

Utilizar una composición profesional, legible y adecuada para impresión.

No incluir información sensible de tarjetas.

El reporte debe contabilizar los pagos según su fecha efectiva de ejecución.

---

# BLOQUE 4 — CONFIGURACIÓN Y ADMINISTRACIÓN

## 23. Centro de configuración

Crear un centro de configuración con navegación interna.

Secciones:

- Perfil.
- Medios de pago.
- Usuarios y permisos.
- Notificaciones.
- Configuración de reportes.
- Apariencia.
- Seguridad.

Mostrar únicamente las secciones autorizadas para cada rol.

En escritorio, utilizar navegación interna lateral y contenido principal.

En móvil, utilizar pantallas independientes con transiciones horizontales suaves.

---

## 24. Medios de pago del gerente

Esta pantalla debe tener una estética de billetera digital premium.

Representar visualmente las tarjetas mediante:

- Degradados azul profundo.
- Acabados oscuros para tarjetas secundarias.
- Reflejos suaves.
- Profundidad.
- Tarjetas apiladas o carrusel.
- Animaciones de selección.
- Transiciones tridimensionales ligeras.

Estas animaciones deben mantenerse en escritorio y móvil.

Mostrar únicamente información permitida:

- Marca.
- Últimos cuatro dígitos.
- Vencimiento.
- Tipo de tarjeta, si está disponible.
- Estado de autorización.

Permitir, cuando la integración lo soporte:

- Registrar una tarjeta.
- Seleccionar tarjeta predeterminada.
- Autorizar su utilización por el asistente.
- Revocar autorización.
- Desvincular tarjeta.

El gerente configura los medios de pago, pero no ejecuta pagos.

El asistente únicamente selecciona y utiliza medios previamente autorizados.

No mostrar saldos bancarios ficticios.

No almacenar CVV bajo ninguna circunstancia.

No implementar formularios propios que capturen información sensible sin utilizar los mecanismos autorizados de la pasarela.

---

## 25. Usuarios y permisos

Mantener únicamente los roles gerente y asistente.

Presentar una interfaz clara que explique sus responsabilidades.

Aplicar la matriz de permisos definida en este documento.

No implementar un sistema complejo de permisos personalizados si no resulta necesario.

No crear nuevos roles.

No debilitar las políticas de seguridad existentes para facilitar la implementación visual.

---

## 26. Notificaciones push

Aprovechar la infraestructura PWA existente.

Diseñar:

- Centro de notificaciones.
- Indicador de notificaciones no leídas.
- Estado del permiso del dispositivo.
- Activación de notificaciones.
- Configuración del horario.
- Estado de dispositivos o suscripciones cuando esté disponible.
- Recordatorios anticipados opcionales.
- Recordatorios de obligaciones vencidas opcionales.

El requerimiento principal es notificar el día del vencimiento de una obligación impaga.

La solución real debe contemplar:

- Service Worker.
- Suscripciones Web Push.
- Permisos del navegador.
- Ejecución programada desde el backend.
- Zona horaria America/Lima.
- Prevención de notificaciones duplicadas.
- Exclusión de obligaciones ya pagadas.
- Manejo de suscripciones inválidas.

En iOS, contemplar las condiciones necesarias para notificaciones Web Push en una PWA instalada.

No utilizar únicamente temporizadores del frontend ni notificaciones internas para afirmar que se cumple el requerimiento.

Si la infraestructura necesaria todavía no está implementada, identificarlo explícitamente.

---

## 27. Configuración de reportes automáticos

Permitir al gerente configurar:

- Correo electrónico destinatario.
- Envío automático mensual.
- Horario de envío.
- Estado de configuración.
- Próximo envío programado.

Utilizar como propuesta predeterminada el primer día de cada mes para enviar el reporte del mes anterior.

La ejecución real debe producirse desde el backend, independientemente de si el usuario tiene abierta la aplicación.

Evitar envíos automáticos duplicados.

Registrar errores y permitir reintentos controlados.

No exponer credenciales de servicios de correo en el frontend.

---

## 28. Apariencia

Implementar:

- Modo claro predeterminado.
- Modo oscuro.
- Preferencia del sistema operativo.
- Preferencias de animación.
- Densidad de tablas, cuando resulte útil.

Persistir las preferencias entre sesiones.

Respetar prefers-reduced-motion.

Mantener la identidad azul en ambos temas.

---

## 29. Perfil y seguridad

Diseñar una sección sencilla para:

- Información del usuario.
- Rol.
- Correo electrónico.
- Cambio de contraseña, si la autenticación lo permite.
- Información de sesión.
- Cierre de sesión.

No incorporar biometría, múltiples organizaciones ni funcionalidades empresariales complejas fuera del alcance.

---

## 30. Motion design obligatorio

Las animaciones son una parte fundamental del rediseño, no un complemento opcional.

Deben estar presentes tanto en escritorio como en dispositivos móviles.

### Animaciones principales

- Login: figura tridimensional flotante.
- Sidebar: expansión y contracción fluida.
- Navegación: indicador activo animado.
- Cambio de página: fade y desplazamiento.
- Dashboard: aparición escalonada.
- Indicadores financieros: contadores progresivos.
- Gráficas: trazado o crecimiento animado.
- Tarjetas bancarias: profundidad, desplazamiento y selección.
- Botones: hover, presión y respuesta visual.
- Formularios: expansión suave de campos dinámicos.
- Drawers: desplazamiento lateral.
- Bottom sheets: desplazamiento inferior.
- Modales: aparición y escala sutil.
- Tooltips: aparición rápida y elegante.
- Interruptores: transición elástica controlada.
- Skeletons: movimiento sutil.
- Confirmaciones: check animado.
- Errores: transición visual clara y moderada.

### Duraciones orientativas

- Hover y microinteracciones: 120–180 ms.
- Botones: 150–220 ms.
- Formularios: 220 ms.
- Cambio de página: 250 ms.
- Sidebar: 300 ms.
- Drawers: 300 ms.
- Bottom sheets: 350 ms.
- Aparición del dashboard: 450 ms.
- Tarjetas bancarias: 500 ms.
- Contadores financieros: 600 ms.
- Confirmaciones: 650 ms.
- Gráficas: 600–800 ms.

Utilizar curvas de movimiento consistentes.

Priorizar transform y opacity cuando sea posible.

Evitar animaciones que bloqueen acciones, produzcan saltos de layout o reduzcan la productividad.

No animar indiscriminadamente todos los elementos.

Las animaciones financieras deben representar estados reales, no simular resultados exitosos.

---

## 31. Experiencia móvil premium

La versión móvil debe diseñarse como una experiencia independiente, no como una reducción automática de la versión de escritorio.

Inspirarse en aplicaciones financieras modernas.

Características obligatorias:

- Navegación inferior flotante.
- Encabezados expresivos.
- Cifras financieras protagonistas.
- Tarjetas con profundidad.
- Espaciado generoso.
- Áreas táctiles amplias.
- Bottom sheets.
- Gestos naturales cuando aporten valor.
- Formularios adaptados al teclado.
- Gráficas legibles.
- Transiciones horizontales.
- Respeto de safe areas.
- Ausencia de scroll horizontal accidental.

No utilizar tipografías diminutas.

No comprimir tablas de escritorio dentro de pantallas móviles.

Mantener las animaciones de tarjetas, dashboards y botones.

Verificar especialmente dispositivos de 375, 390 y 430 píxeles de ancho.

---

## 32. Stack tecnológico

Conservar el stack existente siempre que sea viable.

Preferencias:

- React.
- Vite.
- JavaScript existente.
- Tailwind CSS.
- Supabase.
- Motion for React.
- Recharts.
- Lucide Icons.

Antes de instalar nuevas dependencias, comprobar si ya existen alternativas adecuadas en el repositorio.

No instalar dos librerías que resuelvan el mismo problema.

No migrar innecesariamente a:

- Next.js.
- TypeScript.
- Otra base de datos.
- Otro proveedor de autenticación.
- Una arquitectura de microservicios.

Para los elementos tridimensionales, priorizar:

- SVG personalizado.
- Recursos gráficos optimizados.
- CSS.
- Motion.
- Transformaciones tridimensionales ligeras.

Utilizar Three.js únicamente si existe una necesidad visual demostrable y no compromete el rendimiento ni el plazo de entrega.

No añadir dependencias pesadas únicamente por razones decorativas.

---

## 33. Evitar estética genérica de inteligencia artificial

No quiero:

- Dashboards compuestos exclusivamente por tarjetas idénticas.
- Degradados en todos los componentes.
- Glassmorphism excesivo.
- Sombras exageradas.
- Iconos decorativos innecesarios.
- Títulos gigantes sin propósito.
- Grandes espacios vacíos.
- Textos genéricos de bienvenida.
- Etiquetas y badges innecesarios.
- Métricas inventadas.
- Interfaces excesivamente simétricas.
- Animaciones repetitivas sin significado.
- Componentes que parezcan plantillas administrativas sin personalización.
- Una copia superficial del diseño actual.

Quiero:

- Jerarquía visual intencional.
- Composiciones diferenciadas.
- Identidad de marca reconocible.
- Tipografía cuidada.
- Contraste.
- Profundidad localizada.
- Equilibrio entre estética y productividad.
- Microinteracciones elegantes.
- Elementos visuales personalizados.
- Consistencia entre pantallas.
- Sensación de producto terminado.

La referencia visual adjunta debe orientar la calidad estética, composición y personalidad del resultado.

No limitarse a reproducir su paleta de colores.

---

## 34. Seguridad e integridad financiera

No comprometer la seguridad para facilitar una demostración.

Revisar:

- Autenticación.
- Autorización por rol.
- Políticas RLS.
- Acceso a comprobantes.
- Almacenamiento de archivos.
- Exposición de variables de entorno.
- Operaciones financieras.
- Validaciones del backend.

No introducir:

- Claves secretas en el frontend.
- Credenciales en el repositorio.
- CVV almacenados.
- Números completos de tarjetas almacenados.
- Comprobantes financieros públicamente accesibles sin justificación.
- Operaciones de pago sin autorización.
- Estados financieros ficticios.

Si detectas políticas inseguras existentes, documenta el hallazgo y corrígelo dentro del alcance autorizado cuando sea viable.

No ejecutar migraciones destructivas ni modificar datos de producción sin autorización explícita.

---

## 35. Estrategia de implementación

### Fase 0 — Inspección

- Revisar el estado actual del repositorio.
- Identificar cambios locales existentes.
- Identificar funcionalidades implementadas.
- Identificar componentes reutilizables.
- Identificar riesgos y dependencias.
- Establecer una estrategia breve.

No detenerte después de presentar el plan. Continúa con la implementación.

### Fase 1 — Fundamentos visuales

- Sistema de diseño.
- Identidad de marca.
- Tipografía.
- Temas.
- Componentes compartidos.
- Sistema de animaciones.
- Layout principal.
- Navegación.

### Fase 2 — Experiencia principal

- Login.
- Dashboard del gerente.
- Dashboard del asistente.
- Experiencia móvil.

### Fase 3 — Gestión operativa

- Obligaciones.
- Detalles.
- Formularios.
- Proveedores.
- Pago manual.
- Interfaz de pago directo.
- Préstamos.

### Fase 4 — Control financiero

- Panorama financiero.
- Gráficas.
- Detalle mensual.
- Reportes.
- Diseño del PDF.

### Fase 5 — Configuración

- Medios de pago.
- Usuarios y permisos.
- Notificaciones.
- Configuración de reportes.
- Apariencia.
- Perfil.

### Fase 6 — Validación

- Revisión visual.
- Pruebas funcionales.
- Pruebas responsivas.
- Revisión de accesibilidad.
- Revisión de seguridad.
- Corrección de errores.
- Verificación de compilación.

Trabaja en incrementos coherentes y evita refactorizaciones ajenas al objetivo.

Prioriza los requerimientos del profesor y la calidad visual de las pantallas principales.

Si una funcionalidad depende de credenciales, infraestructura externa o decisiones pendientes, no bloquees todo el rediseño por ella. Implementa la interfaz y los estados correspondientes, documenta el bloqueo y continúa con el trabajo independiente.

---

## 36. Validación visual obligatoria

No considerar terminado el rediseño únicamente porque el código compila.

Utilizar Playwright, herramientas de navegador disponibles o mecanismos equivalentes para inspeccionar visualmente el sistema.

Verificar como mínimo:

### Escritorio

- 1440 × 900.
- 1280 × 800.

### Tablet

- 768 × 1024.

### Móvil

- 375 × 812.
- 390 × 844.
- 430 × 932.

Capturar y revisar:

- Login.
- Dashboard del gerente.
- Dashboard del asistente.
- Listado de obligaciones.
- Drawer de detalle.
- Formulario de obligación.
- Proveedores.
- Registro manual de pago.
- Confirmación de pago directo.
- Préstamos.
- Panorama financiero.
- Reportes.
- Medios de pago.
- Configuración.

Revisar los temas claro y oscuro.

Verificar las animaciones mediante interacción real, grabaciones o capturas de estados sucesivos cuando las herramientas disponibles lo permitan.

Corregir:

- Desbordamientos.
- Elementos superpuestos.
- Contraste insuficiente.
- Espaciados inconsistentes.
- Tipografías demasiado pequeñas.
- Navegación defectuosa.
- Componentes sin estados interactivos.
- Animaciones ausentes o defectuosas.
- Problemas de rendimiento.

Comparar visualmente el resultado con las referencias aprobadas.

Si el resultado sigue pareciendo una plantilla administrativa genérica, continuar refinándolo.

---

## 37. Pruebas funcionales y criterios de aceptación

Verificar:

1. El gerente no puede registrar obligaciones.
2. El gerente no puede registrar pagos manuales.
3. El gerente no puede ejecutar pagos directos.
4. El asistente no puede administrar tarjetas.
5. El asistente no puede acceder a funcionalidades financieras exclusivas del gerente.
6. Las restricciones de permisos no dependen únicamente de ocultar botones.
7. El listado principal excluye obligaciones pagadas.
8. El listado incluye obligaciones impagas anteriores.
9. Los filtros y búsquedas funcionan correctamente.
10. Los formularios validan los datos.
11. Los pagos manuales conservan sus comprobantes.
12. El panorama financiero utiliza los últimos 12 meses dinámicamente.
13. Seleccionar un mes actualiza su detalle.
14. Los importes no se duplican.
15. Los reportes representan correctamente los pagos del período.
16. Las preferencias visuales se conservan.
17. La navegación funciona en escritorio y móvil.
18. Las animaciones están implementadas realmente.
19. Los estados de carga, error y ausencia de datos son claros.
20. Las operaciones financieras no muestran confirmaciones ficticias.
21. El código compila correctamente.
22. No existen errores críticos en la consola.
23. Las funcionalidades existentes no presentan regresiones.
24. Las notificaciones y reportes automáticos se verifican de extremo a extremo si la infraestructura está disponible.
25. Los servicios externos no configurados se identifican explícitamente como pendientes.

Ejecutar los comandos de lint, pruebas y build disponibles en el repositorio.

No afirmar que una prueba pasó si no fue ejecutada.

---

## 38. Entregables finales

Al finalizar, proporcionar:

### Implementación

- Código del frontend rediseñado.
- Sistema de diseño reutilizable.
- Identidad visual personalizada.
- Interfaces responsivas.
- Animaciones funcionales.
- Navegación diferenciada por rol.

### Evidencia visual

- Capturas de las pantallas principales en escritorio.
- Capturas de las pantallas principales en móvil.
- Evidencia del tema oscuro.
- Evidencia de animaciones cuando sea posible.

### Informe técnico breve

Indicar:

- Archivos y módulos modificados.
- Funcionalidades conservadas.
- Funcionalidades implementadas.
- Dependencias añadidas y justificación.
- Pruebas ejecutadas y resultados.
- Regresiones detectadas y corregidas.
- Bloqueos técnicos.
- Funcionalidades pendientes de integración.
- Riesgos de seguridad identificados.
- Decisiones tomadas sin instrucciones explícitas.

### Informe de eficiencia

Indicar, únicamente cuando exista evidencia:

- Agentes utilizados.
- Responsabilidades delegadas.
- Consumo de tokens disponible.
- Pruebas ejecutadas.
- Reintentos relevantes.
- Bloqueos y soluciones.

No inventar métricas.

---

## 39. Restricciones finales

- No realizar pagos reales.
- No utilizar credenciales de producción para pruebas.
- No desplegar cambios a producción sin autorización.
- No realizar push automático al repositorio remoto sin autorización.
- No eliminar cambios locales de otros colaboradores.
- No modificar el PoC de Mercado Pago salvo autorización específica.
- No sustituir funcionalidades reales por simulaciones ocultas.
- No ampliar innecesariamente el alcance.
- No detener toda la implementación por decisiones menores de diseño.

El objetivo no es producir otra propuesta conceptual.

El objetivo es implementar un frontend funcional, visualmente sobresaliente, consistente, seguro dentro de su alcance y preparado para la integración financiera posterior.

Comienza inspeccionando el repositorio y las referencias visuales adjuntas. Define una estrategia breve y procede con la implementación.
