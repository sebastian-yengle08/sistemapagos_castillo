# Etapa 3.3.2: preparación de producción (instrucciones generales)

Este documento describe el procedimiento general de puesta en producción y recuperación. No contiene identificadores de proyectos, inventarios reales, datos de negocio, credenciales ni detalles de vulnerabilidades abiertas: esa información está en documentación privada del equipo, fuera del repositorio.

La evidencia redactada de las pruebas está en [evidencia-3.3.2.md](evidencia-3.3.2.md).

## 1. Principios

- **Migraciones:** nunca se editan migraciones ya aplicadas en producción ni se manipula el historial de migraciones sin una justificación verificada.
- **Corrección hacia adelante:** si el esquema migrado es correcto, se corrige con una migración nueva o con un despliegue nuevo.
- **Vercel no revierte la base de datos.** Una vez aplicadas las migraciones, `vercel rollback` por sí solo no es válido: el frontend anterior no es compatible con el esquema nuevo.
- **Restaurar es destructivo.** Requiere autorización expresa, análisis de impacto y ensayo previo en un entorno de pruebas.
- **Cuentas de autenticación:** las migraciones no modifican `auth.users`. Las contraseñas nunca se exportan en respaldos.
- **Bucket de comprobantes:** no debe volver a ser público. Cualquier restauración que lo haga se trata como riesgo de seguridad explícito.

## 2. Requisitos antes de intervenir

1. El registro público de Auth está desactivado y se verifica con la API antes de empezar.
2. Las cuentas de gerente y asistente inician sesión correctamente antes de la intervención.
3. El PR está aprobado por una persona distinta de su autor.
4. Se hace un respaldo inmediato y se verifica que es recuperable (esquema, datos, políticas, roles, comprobantes y metadatos de Storage).
5. Se avisa al equipo de la ventana de intervención.
6. Se cumplen todas las condiciones de suspensión de escrituras (§5.1, punto 3). Si alguna no está verificada, es NO-GO.

## 3. Verificación previa del estado de migraciones

Sintaxis comprobada con `--help` en Supabase CLI 3.5.0 (`npx supabase@3.5.0`). En esa versión, `migration list`, `migration repair` y `db push` actúan sobre la base **local por defecto**; el destino remoto se indica con `--remote=<ref|branch|url>`. Nunca se omite.

**Identificar el destino** (antes de cualquier comando remoto):
1. `npx supabase@3.5.0 projects list`: localizar el proyecto de Pagos Castillo por nombre y región, y anotar su ref `<PROJECT_REF>` (en documentación privada, no aquí).
2. Comprobar que ese ref es el que usa el frontend desplegado (URL de Supabase del bundle) y el que figura en la documentación privada. Si alguno no coincide, detenerse.
3. Cada comando remoto lleva `--remote=<PROJECT_REF>`, Primero se ejecuta en modo de solo lectura (`migration list`, `db push --dry-run`) y se comprueba que el proyecto que indica la salida es `<PROJECT_REF>`. Si no lo indica o no coincide, interrumpir.

**Verificación previa** (solo lectura):
1. `npx supabase@3.5.0 migration list --remote=<PROJECT_REF>`: historial registrado frente a los archivos del repositorio.
2. `npx supabase@3.5.0 db push --remote=<PROJECT_REF> --skip-vault --dry-run`: debe listar exactamente las migraciones pendientes esperadas. Cualquier diferencia detiene el proceso.
3. Comparar el esquema real con el esperado (consultas de solo lectura). Objetos sin migración que los explique detienen el proceso.

## 4. Procedimiento de recuperación

Antes de elegir un escenario hay que determinar primero el estado exacto del historial y del esquema.

### 4.1 Migración fallida sin cambios aplicados

`db push` aplica las migraciones en orden y registra cada una al completarla. Si una falla, la siguiente nunca se ejecuta y la fallida no figura en el historial.

- **Confirmar:** la migración fallida no aparece en el historial y el esquema no contiene sus objetos.
- **Acción:** corregir el archivo de la migración fallida **en la rama**, sin cambiar su nombre, y repetir el dry-run. Como no está registrada, `db push` la volverá a ejecutar: es el comportamiento correcto.
- Si la corrección no es posible en el momento, no se despliega nada más.

### 4.2 Migración parcialmente aplicada

Puede ocurrir si la sentencia que falla no está dentro de una transacción o si el error aparece después de cambios no transaccionales.

Como la migración no quedó registrada en el historial, `db push` intentará ejecutarla de nuevo completa y probablemente fallará sobre los objetos que ya existen. Una migración posterior **no** resuelve esto: nunca llegaría a ejecutarse mientras la anterior siga bloqueando.

Reconciliación supervisada (con autorización expresa en cada paso):
1. **Detener:** no reintentar `db push` ni desplegar.
2. **Inspeccionar el estado real** (solo lectura): qué objetos, políticas, permisos y datos de la migración existen y cuáles faltan. Guardar la evidencia.
3. **Respaldo** del estado actual antes de reparar.
4. **Reparación controlada**, una de estas dos:
   - completar a mano, en una transacción, exactamente las sentencias que faltan de esa migración, sin cambiar su archivo; o
   - revertir a mano lo que se aplicó parcialmente, para volver al estado previo a esa migración.
5. **Verificar** que el esquema coincide con el resultado completo de la migración (primera opción) o con el estado previo (segunda opción).
6. **Si se completó:** verificar estructura (objetos, columnas, índices, políticas, permisos), datos (conteos y transformaciones esperadas) y comportamiento (`verificar_seguridad()`, `verificar_migracion_pagos()` y acceso por rol). Solo entonces, tras identificar el destino (§3), registrarla con `npx supabase@3.5.0 migration repair --status applied --remote=<PROJECT_REF> <versión>`, tras comprobar el destino con `migration list --remote=<PROJECT_REF>`. Sin `--remote`, el comando modificaría la base local. Después, `migration list --remote=<PROJECT_REF>` debe mostrarla aplicada y el `db push --dry-run` siguiente ya **no** debe incluirla.
7. **Si se revirtió:** no se toca el historial. El `db push --dry-run` siguiente **debe incluir de nuevo** la migración fallida, seguida de las posteriores. Si no aparece, detenerse.

Si el estado no se puede determinar con certeza, se pasa a restauración (§5).

### 4.3 Migraciones anteriores aplicadas correctamente

- Las migraciones con registro en el historial se consideran válidas y no se modifican.
- Un fallo posterior se trata en su propio escenario, sin tocar las aplicadas.

### 4.4 Diferencias entre el esquema real y el historial

Si el esquema contiene objetos sin migración que los explique, o el historial registra una migración que no tiene efecto en el esquema:

- **No se reparan historiales a mano.** Se documenta la diferencia con evidencia (salida de la consulta de solo lectura).
- Se decide entre: (a) una migración nueva que alinee el esquema, o (b) restauración. Ambas requieren autorización.

### 4.5 Corrección supervisada frente a restauración

| Situación | Procedimiento |
|---|---|
| Las migraciones son correctas y el despliegue falla | Reintentar el despliegue desde una copia limpia del mismo commit aprobado, o desplegar un commit corregido aprobado. No se revierte la base de datos. |
| El despliegue funciona pero hay errores funcionales | Corregir en una rama, abrir PR, aprobar y desplegar. Si el problema es un Cron Job, se corrige o retira de `vercel.json` y se despliega de nuevo. |
| El esquema migrado es incorrecto o inseguro | Corrección supervisada con autorización: migración nueva o restauración, según el análisis. |
| Hay que restaurar base de datos y frontend juntos | Restauración controlada, descrita en §5. Requiere autorización expresa. |

## 5. Restauración conjunta (solo con autorización expresa)

No se ejecuta de forma automática ni como primer recurso. Un DROP de esquema o de la base nunca forma parte de un procedimiento automático.

### 5.1 Requisitos previos

1. **Análisis de impacto aprobado:** qué se pierde, qué cambios posteriores al respaldo existen y a quién afecta.
2. **Ensayo previo** de la restauración completa en un entorno de pruebas, con el mismo procedimiento, antes de tocar producción.
3. **Suspensión de escrituras.** Hoy **no existe un mecanismo verificado** en este proyecto (Vercel Hobby, Supabase Free) para bloquear todas las vías de escritura. Esta etapa no lo implementa. Cada fila es una condición de **NO-GO**: si no hay un bloqueo verificado en el momento de intervenir, no se interviene.

   | Vía de escritura | Por qué no basta lo obvio | NO-GO mientras no se verifique |
   |---|---|---|
   | Sesiones existentes y renovación de tokens | Esperar a que caduque el access token no basta: la sesión lo renueva con su refresh token | Que las sesiones de todas las cuentas estén revocadas (no solo caducadas) y que un intento de renovación falle |
   | Escrituras directas a la API de Supabase | La clave pública está en el frontend; con una sesión válida se escribe sin pasar por Vercel | Que ninguna sesión válida pueda escribir (consecuencia de la fila anterior) |
   | Despliegues anteriores y alternativos | Cada despliegue de Vercel sigue accesible por su URL propia y usa la misma base | Que ningún despliegue distinto del aprobado responda con la aplicación |
   | Endpoints con credenciales privilegiadas (`/api/*` con clave de servicio) | Funcionan en cualquier despliegue accesible, con la clave de servicio | Igual que la fila anterior, para todos los despliegues |
   | Crons | Se ejecutan contra el despliegue de producción; quitarlos de `vercel.json` requiere desplegar | Que ambos crons estén desactivados y que su siguiente ejecución programada no caiga en la ventana |
   | Operaciones y transacciones en curso | Que no haya actividad en los registros no demuestra que estén bloqueadas | `pg_stat_activity` sin sesiones de la aplicación ni transacciones abiertas (salvo la propia), **después** de cumplir las filas anteriores |

   **Comprobaciones obligatorias antes del respaldo definitivo** (con cuentas de prueba, y revirtiendo cualquier escritura de prueba que sí se acepte):
   - **Token previo al bloqueo:** obtener un access token de una cuenta **antes** de aplicar el bloqueo y, después, intentar con él una escritura mínima contra la API de Supabase. Si se acepta, es NO-GO.
   - **Endpoints privilegiados del despliegue activo:** con el bloqueo aplicado, invocar cada endpoint de `/api/*` que use la clave de servicio, con y sin autorización válida. Si alguno acepta una escritura, es NO-GO.

   **Requisito pendiente antes de intervenir en producción:** definir y verificar un mecanismo concreto para cada fila. Hasta entonces, la intervención es NO-GO.

   **Reactivación:** solo con la migración o restauración verificada (§5.4): versión compatible desplegada, crons reactivados, inicio de sesión por rol comprobado y aviso al equipo.
4. **Respaldo del estado actual** (posterior a la intervención), para análisis y para conservar cambios.

### 5.2 Cambios posteriores al respaldo

- Comparar el estado actual con el respaldo (filas nuevas, modificadas y borradas en las tablas de negocio, y archivos nuevos en Storage).
- Cada cambio se exporta y se revisa con su responsable. **Nunca se descartan en silencio.**
- Decidir caso por caso: reinsertar, reconciliar a mano o aceptar la pérdida, siempre con registro de la decisión.

### 5.3 Pasos de restauración (orientativos, a ejecutar y revisar en el ensayo)

Se distinguen tres ámbitos ([diseño del esquema de Storage](https://supabase.com/docs/guides/storage/schema/design)):
- **Estructuras administradas por Supabase** (esquema `storage`: tablas, funciones, triggers y migraciones internas). **No se restauran desde un dump** ni se escriben directamente: ningún INSERT, UPDATE o DELETE sobre `storage.objects` ni `storage.buckets`.
- **Políticas propias de la aplicación** sobre `storage.objects` (las que crean las migraciones del repositorio). Se restauran solo esas, revisadas, nunca el esquema completo.
- **Archivos**: solo con la API oficial (paso 4).

1. Restaurar **roles** del respaldo, sin contraseñas.
2. Restaurar el **esquema de `public`** desde el respaldo previo a la intervención. Sin DROP automático sobre objetos que contengan datos sin antes haberlos exportado. El esquema `storage` no se restaura.
3. Restaurar **datos** de `public` (COPY).
4. **Storage, con la API oficial** y el bucket privado en todo momento:
   - `getBucket()`: si existe y no es privado, `updateBucket(..., { public: false })`; si no existe, `createBucket(..., { public: false })`.
   - Subir cada archivo del respaldo con `upload()`, conservando su ruta exacta.
   - Verificar: hash de cada archivo descargado frente al respaldo, referencias desde los pagos, URL firmada válida, URL pública rechazada y permisos por rol.
   - Si no se puede garantizar la privacidad en algún paso, detener el procedimiento.
   - Pendiente: ensayo de esta restauración en un entorno aislado.
5. Restaurar **políticas RLS** de `public` y las propias de la aplicación sobre `storage.objects`, tal como estaban en el respaldo, sin reponer políticas eliminadas por motivos de seguridad.
6. Restaurar **permisos** de los roles `anon`, `authenticated` y `service_role` tal como estaban.
7. **Historial de migraciones:** dejarlo coherente con el esquema restaurado (la tabla de historial registra lo que realmente se aplicó).
8. **Bucket de comprobantes:** permanece **privado durante toda la restauración** y después. Ningún paso lo pone público, ni siquiera de forma temporal. Si el estado del respaldo era público, no se reproduce.
9. **Frontend:** desplegar el commit de la versión compatible con el esquema restaurado. No se usa la versión posterior con un esquema anterior, ni al revés.

### 5.4 Verificación tras la restauración

- Conteos de cada tabla frente al respaldo, más los cambios posteriores reconciliados.
- Hashes de los archivos de Storage frente al respaldo.
- Políticas y permisos frente al inventario del respaldo.
- Inicio de sesión de gerente y asistente, y acceso por rol.
- `verificar_seguridad()` y `verificar_migracion_pagos()`.
- Comprobación de que el bucket de comprobantes no es accesible sin sesión.

## 6. Verificaciones después del despliegue

Cada punto se marca como **verificado**, **pendiente** o **no verificable** según lo que se haya comprobado de verdad. Una respuesta HTTP 200 no significa entrega efectiva.

**Autenticación y permisos**
- Registro público efectivamente desactivado (API y panel).
- Inicio de sesión de gerente y asistente.
- Restricciones por rol: cada cuenta solo ve y modifica lo que le corresponde.
- Sin acceso anónimo a tablas de negocio.

**Comprobantes**
- Lectura de comprobantes mediante URL firmada.
- Rechazo de URLs públicas (sin firma).

**Reportes y correo**
- Envío de reporte a un destinatario de prueba.
- Recepción real en la bandeja del destinatario (confirmada por una persona, no por la respuesta del servidor).
- Apertura del PDF y comprobación de su contenido.

**Notificaciones Web Push**
- Activación en un navegador real.
- Recepción con la pestaña cerrada.
- Apertura de la aplicación al pulsar la notificación.
- Ausencia de duplicados ante una segunda ejecución.

**Cron Jobs**
- Registrados en Vercel con las expresiones aprobadas.
- Ejecución manual de cada endpoint: respuesta 401 sin autorización.
- Ejecución programada: solo se marca como verificada cuando haya ocurrido de verdad y con su registro.

## 7. Despliegue en Vercel

El proyecto de Vercel **no está conectado a GitHub** (verificado con `vercel project inspect`: «Git Repository: Not connected»). Un merge a `main` **no** despliega. Cada despliegue es manual (`vercel deploy --prod`) desde una copia limpia de un commit aprobado. Si alguien conecta el repositorio, esta sección deja de ser válida y debe revisarse antes de fusionar.

## 8. Límites de las pruebas locales

Las pruebas sobre una copia local con PGlite validan migraciones, restricciones, RLS, funciones y el procedimiento de restauración sobre el esquema y los datos de producción. **No validan:** GoTrue (inicio de sesión real), la API de Storage (URLs firmadas, tipos MIME, tamaño), PostgREST ni concurrencia real. Esas verificaciones dependen del proyecto de Supabase real y se hacen después del despliegue, como se indica en §6.
