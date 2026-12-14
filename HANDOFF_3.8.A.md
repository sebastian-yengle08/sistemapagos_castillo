# Handoff 3.8.A — Consolidación del resumen

## Base y alcance

Rama `feat/dashboard-consolidation`, base `00c5564dcf42e25d29efa6fb1ceee1cf21ff5537`. Se conservan `.worktrees/` y los datos locales existentes. No se modificaron producción, migraciones, Mercado Pago, notificaciones ni el generador del PDF. No se realizó push, merge ni despliegue.

## Decisiones

- `/deudas` sigue siendo el destino inicial. La navegación ofrece Obligaciones, Resumen y Préstamos en ese orden; el resto de opciones conserva los permisos de cada rol. `/dashboard` conserva su ruta y `/estadisticas` redirige al resumen únicamente para el gerente.
- El gerente dispone de obligaciones pendientes globales, incluidos vencimientos futuros, agenda, evolución de 12 meses, detalle y distribución. El listado operativo mantiene sus reglas actuales y excluye pagadas; la interfaz explica la diferencia con el total global.
- Una única selección mensual sincroniza barras y selector. El cálculo usa vencimiento e importe original y separa pagadas y pendientes en céntimos. El detalle presenta ocho filas inicialmente y permite desplegar las demás; las pagadas solo se consultan en el PDF.
- La dona representa el total mensual, incluidas pagadas, y enumera importes y porcentajes. Las categorías conocidas sin importe figuran en la leyenda cuando el total es positivo; si es cero se muestra estado vacío.
- El enlace a `/reportes?mes=AAAA-MM` abre el periodo seleccionado incluso si no hay datos en ese mes. El PDF permanece intacto. Los pagos efectivos del reporte usan su fecha de pago, que puede diferir del vencimiento de las obligaciones del resumen.
- El asistente conserva el resumen operativo y no accede a la analítica ni a los reportes del gerente. La agenda se conserva dentro de su tarjeta original; la separación de tarjetas se aplica al gerente. La corrección fue comprobada por el revisor visual en navegador.

## Validación

- `npm.cmd test`: 184 pruebas aprobadas, ninguna fallida.
- `npm.cmd run test:e2e`: aprobado para ambos roles, con cinco ingresos y cierres por rol, latencia de autenticación, recuperación y rutas iniciales.
- Build y `git diff --check`: aprobados. Vite advierte que el bundle principal supera 500 kB.
- E2E `e2e/resumen-local.mjs`: aprobado con Chrome, Vite y Supabase locales. Comprueba ambos roles, orden de navegación, destino inicial, restricciones y redirección, selección alternada de 12 barras y selector, importes y porcentajes frente a 144 registros locales, meses completamente pagados, acceso a detalle individual y apertura del reporte del mes. No se crearon ni eliminaron datos.
- E2E `node e2e/resumen-mes-vacio-local.mjs`: aprobado contra Supabase local en solo lectura. Se simuló exclusivamente el reloj del navegador para incluir marzo de 2027, sin obligaciones; total, pagado y pendiente fueron S/ 0.00, el detalle y la distribución mostraron sus estados vacíos, sin NaN ni porcentajes inválidos y sin errores JavaScript. Después se seleccionaron abril de 2026, completamente pagado, y noviembre de 2026, con obligaciones pendientes; ambos mostraron su estado correspondiente. No se escribieron, alteraron ni eliminaron registros.
- Revisión visual en Chromium a 1440, 1280, 768, 390 y 320 px, en modos claro y oscuro y con lateral expandida y contraída: sin desbordamiento horizontal. Se comprobaron interacción táctil y teclado. Las capturas se encuentran en `evidencias/`.

## Limitaciones

- La prueba del mes vacío adelanta el reloj exclusivamente en el navegador para obtener una ventana con los tres estados; su ejecución requiere que los datos locales disponibles conserven un mes pagado, uno pendiente y uno vacío en una misma ventana de 12 meses.
- A 320 px las barras tienen aproximadamente 17 px de ancho; existe el selector de meses como alternativa para interacción táctil.
- Las capturas anteriores usan fuentes de respaldo, por lo que la comparación tipográfica con las capturas actuales tiene esa limitación.
- El reporte distingue pagos por fecha efectiva frente a obligaciones por vencimiento; conviene explicar esa diferencia durante la demostración.
- El aviso del bundle superior a 500 kB permanece pendiente de optimización, fuera del alcance de esta consolidación.
