# Backend de Pagos Castillo (Supabase)

### Entorno local (PowerShell)

La migración `20261210000012_tarjetas_operativas.sql` responde a las observaciones del prototipo del 10 de diciembre de 2026. Conserva los medios históricos incompatibles y sus referencias, los desactiva y retira su condición de predeterminados; solo permite registrar o activar tarjetas. Los destinos históricos de proveedores se conservan, pero no se pueden crear nuevos destinos Yape o Plin. Los pagos manuales no cambian. Aplicar únicamente en el entorno local autorizado; no se ha aplicado al remoto.

La CLI se ejecuta sin instalación global: `npx.cmd --yes supabase@3.5.0 start` y
`npx.cmd --yes supabase@3.5.0 stop`. Los puertos locales usan la serie 5532x.
La prueba `supabase/tests/real.local.mjs` solo admite `http://127.0.0.1:55321` y requiere
`LOCAL_SUPABASE_URL`, `LOCAL_SUPABASE_ANON_KEY` y `LOCAL_SUPABASE_SERVICE_KEY` obtenidas
con `npx.cmd --yes supabase@3.5.0 status -o json`. Crea datos sintéticos y guarda las
cuentas de prueba en `.env.test.local` (ignorado); `.env.local` contiene solo datos públicos.

Una subida puede quedar huérfana si falla o queda sin respuesta el registro del pago. El cliente
no elimina archivos ni reintenta el pago automáticamente: primero se debe consultar el estado real.
La limpieza de huérfanos queda pendiente para un proceso administrativo del servidor que verifique
que ningún pago referencia el archivo; no se amplían los permisos de Storage del cliente.

### Presentación del prototipo local

En PowerShell, desde la raíz del repositorio:

```powershell
npm ci
npm run setup:local
npm run dev
```

El instalador comprueba los archivos existentes sin sobrescribirlos, valida la instancia local,
crea o reutiliza las cuentas sintéticas y ejecuta la carga de presentación. Consulta los correos y
la clave en `.env.test.local`, o vuelve a ejecutar `npm run setup:local`. No compartas ni versiones
ese archivo. La prueba `real.local.mjs` crea cuentas nuevas y no debe usarse para preparar el entorno.

Abrir la dirección que muestra Vite. La carga solo acepta `127.0.0.1:55321`, no se ejecuta sola y
se puede repetir; los datos de otras pruebas locales se conservan. Para detener Supabase:
`npx.cmd --yes supabase@3.5.0 stop`. Las cuentas y roles se administran desde Supabase Auth;
la aplicación solo los consulta y no permite eliminar ni modificar al último gerente. El panel
administrativo externo no impone esa protección: debe conservarse al menos un gerente activo.

Estado: **etapa 3.1.B** (esquema, seguridad y pruebas). Todavía **no** hay login real ni el frontend usa estas tablas:
la app sigue funcionando en modo demostración local. Nada de esto se ha aplicado en ninguna base remota.

> `schema.sql` **ya no se ejecuta**: quedó vacío a propósito (su versión anterior abría la base al rol `anon`).
> Todo el SQL vive en `migrations/`.

## Migraciones y orden de aplicación

Se aplican **en este orden**, una por una. Todas son idempotentes (se pueden repetir) y ninguna borra datos.

| # | Archivo | Qué hace |
|---|---|---|
| 1 | `20261210000001_base_heredada.sql` | Tablas del prototipo (`recibos`, `prestamos`, `historial`) **solo si no existen**. **No** es un reflejo verificado de la base real. |
| 2 | `20261210000002_roles.sql` | `rol_actual()` (única fuente de verdad del rol) y `perfiles`. |
| 3 | `20261210000003_esquema.sql` | Tablas nuevas (`pagos`, `proveedores`, `medios_pago`, `medios_pago_secreto`, `transacciones_pago`, `preferencias`) y columnas nuevas. Restricciones sobre datos viejos como `NOT VALID`. |
| 4 | `20261210000004_migrar_pagos_legado.sql` | Copia `recibos.pago` (jsonb) a `pagos`. No toca la columna antigua. Deja `verificar_migracion_pagos()`. |
| 5 | `20261210000005_funciones.sql` | `registrar_pago`, `corregir_pago`, `crear_prestamo`, `editar_prestamo`. |
| 6 | `20261210000006_auditoria.sql` | Disparadores que escriben `historial`. |
| 7 | `20261210000007_permisos_rls.sql` | Quita las políticas abiertas, crea las nuevas, recorta permisos por columna y deja el bucket `vouchers` privado. |
| 8 | `20261210000008_reportes_y_push_heredados.sql` | Preserva `reportes_enviados` y `push_suscripciones` (las crea solo si faltan), quita sus políticas abiertas y las deja solo para el servidor (el gerente lee `reportes_enviados`). No borra datos. |
| 9 | `20261210000009_configuracion.sql` | `listar_cuentas()` y `seleccionar_medio_predeterminado()` (solo gerente). |
| 10 | `20261210000010_reportes_automaticos.sql` | Estados del envío del reporte mensual, índice único de un envío automático por mes, idempotencia de envíos manuales y `reservar_reporte` / `marcar_inicio_smtp` / `finalizar_reporte` (solo `service_role`). Conserva las filas históricas como `enviado` y **marca** (no borra) duplicados automáticos. Detalle: [`docs/backend/reportes.md`](../docs/backend/reportes.md). |
| 11 | `20261210000011_avisos_push.sql` | Avisos Web Push: columnas nuevas en `push_suscripciones` (las filas heredadas quedan sin confirmar, no se borran), tabla `push_envios` con índice único por dispositivo, día, evento y obligación, y las funciones de suscripción, vencimientos del día y reserva atómica (solo `service_role`). Ambas tablas sin políticas ni permisos de cliente. Actualiza `verificar_seguridad()` para reconocer `push_envios`. Detalle: [`docs/backend/avisos-push.md`](../docs/backend/avisos-push.md). |
| 12 | `20261210000012_tarjetas_operativas.sql` | Desactiva medios incompatibles sin borrarlos, restringe los medios operativos a tarjetas y conserva destinos históricos de proveedores. |

Compatibilidad con el esquema heredado, consultas de inspección para el propietario y resultados de las pruebas de instalación limpia y de actualización: [`docs/backend/compatibilidad-esquema.md`](../docs/backend/compatibilidad-esquema.md).

### Antes de aplicar en la base real (obligatorio)

Nadie ha inspeccionado la base remota. Las migraciones asumen el esquema del prototipo y **no deben aplicarse a ciegas**:

1. Pedir al propietario una **exportación del esquema sin datos** (por ejemplo `supabase db dump --linked --schema public,storage` o `pg_dump --schema-only`) o un acceso de **solo lectura** autorizado. No hace falta ningún dato de negocio.
2. Compararla con la migración 1: tablas, columnas, restricciones, triggers, políticas, publicación realtime y bucket. Tablas que existan en la base real y no aquí (`reportes_enviados`, `push_suscripciones`, …) no se tocan, salvo que `reportes_enviados` pierde sus políticas abiertas (migración 7, sección 5) y queda solo para la llave de servicio.
3. Hacer una **copia de seguridad** y aplicar primero en un proyecto o rama de pruebas, nunca primero en producción.
4. Aplicar 1 → 8 (SQL Editor o `supabase db push`). Después correr: `select * from verificar_migracion_pagos();` y revisar cada línea (ver la sección siguiente).
5. Recién entonces, con los datos revisados, validar las restricciones diferidas, una a una (fallan en voz alta si hay datos inválidos; corregir los datos, no la restricción):

   ```sql
   alter table public.recibos   validate constraint recibos_cuota_prestamo_chk;
   alter table public.recibos   validate constraint recibos_tipo_prestamo_chk;
   alter table public.recibos   validate constraint recibos_monto_chk;
   alter table public.recibos   validate constraint recibos_codigo_chk;
   alter table public.recibos   validate constraint recibos_concepto_chk;
   alter table public.prestamos validate constraint prestamos_valores_chk;
   ```

6. Desactivar el **registro público** en Authentication → Providers → Email → "Allow new users to sign up".

### Qué hace la migración de pagos y qué deja para revisar

`recibos.pago` **no se elimina**. Cada pago legible pasa a `pagos` con `origen = 'migrado'` y conserva una copia del jsonb en `legacy_pago`. `verificar_migracion_pagos()` lista, con ejemplos de ids:

- `json_sin_migrar`: monto o fecha ilegibles (p. ej. `"abc"` o `2026-02-31`). No se inventa nada: hay que revisarlos a mano.
- `pagado_sin_pago`: recibos `Pagado` sin ningún pago migrable. **No se cambia su estado.**
- `pendiente_con_pago_vigente`, `pagos_sin_comprobante`, `comprobantes_sin_archivo`, `monto_distinto_del_recibo`.

La columna `recibos.pago` solo debería plantearse quitar en una etapa posterior, cuando ese informe esté en cero o explicado. Mientras tanto **ya no se mantiene** para pagos nuevos (viven solo en `pagos`).

## Roles

- Dos roles: `gerente` y `asistente`. Puede haber varias cuentas de cada uno. No hay multiempresa.
- **Única fuente de verdad:** `auth.users.raw_app_meta_data ->> 'rol'`. Solo se asigna desde un canal administrativo (SQL Editor o API de administración con la llave de servicio), nunca desde la app, y `user_metadata` se ignora (el usuario puede editarlo).
- `rol_actual()` consulta esa fila **en cada operación**: un cambio de rol, un bloqueo (`banned_until`) o una baja rigen de inmediato en la base, sin esperar a que expire el token. Para cortar además la sesión abierta: Authentication → Users → *Sign out*. (Probado, ver pruebas 5.)
- El rol que viaja dentro del JWT **no se usa para decidir permisos**.
- Quien no tiene rol (o está bloqueado) no ve ni escribe nada.
- Sin elevación de privilegios: ningún permiso de tabla sobre `auth` para los roles de la app, y `perfiles` es de solo lectura para ellos.

```sql
-- Asignar o cambiar rol (administrador, SQL Editor)
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"rol":"asistente"}'::jsonb
 where email = '<correo>';
insert into public.perfiles (id, nombre) select id, 'Nombre visible' from auth.users where email = '<correo>';
```

## Matriz de permisos

`L` leer · `C` crear · `E` editar · `B` eliminar · `F` solo mediante función · `—` sin acceso. El anónimo no tiene acceso a nada.

| Entidad | Gerente | Asistente |
|---|---|---|
| `recibos` (obligaciones sueltas) | L | L, C, E y B solo si están **Pendientes** y sin pago en proceso |
| `recibos` (cuotas de préstamo) | L | L; cambios solo por `editar_prestamo`; no se eliminan |
| `prestamos` | L | L; alta/edición solo por `crear_prestamo` / `editar_prestamo` |
| `pagos` | L | L; registrar/corregir solo por `registrar_pago` / `corregir_pago` |
| `proveedores` | L | L, C, E (se desactivan, no se borran) |
| `medios_pago` | L (todos), C y E de tarjetas | L (solo tarjetas activas) |
| `medios_pago_secreto` | — | — (solo servidor) |
| `transacciones_pago` | L | L (solo el servidor escribe) |
| `historial` (auditoría) | L | — |
| `preferencias` | L, E | — |
| `perfiles` | L | L |
| Comprobantes (Storage) | ver | ver y subir (no editar ni borrar) |

`estado`, `pago`, anulaciones, `prestamo_id`, `cuota` y `creado_por` **no se pueden escribir desde el cliente** (permisos por columna). El importe de un pago lo calcula el servidor.

### Funciones transaccionales (RPC) y por qué existen

Solo cinco; el resto es CRUD bajo RLS.

| Función | Justificación |
|---|---|
| `registrar_pago(recibo, mora, fecha, medio, ruta, huella)` | Pago + estado del recibo en una transacción, con el recibo bloqueado (concurrencia); orden de cuotas, rango de fechas, importe calculado en servidor, voucher realmente subido a Storage. |
| `corregir_pago(pago, fecha, medio, ruta, huella, motivo)` | Anula el pago anterior y crea el nuevo enlazado (`reemplaza_a`) atómicamente. El monto y la mora no cambian. |
| `crear_prestamo(...)` | Préstamo + N cuotas atómicos, correlativo sin repetidos, rechazo de préstamo repetido. |
| `editar_prestamo(...)` | Consistencia cuotas ↔ préstamo: lo pagado queda intacto; recalcula fechas y montos de lo pendiente. |
| `cancelar_prestamo(prestamo, motivo)` | Cancelación **lógica** y auditada de un préstamo y sus cuotas. Bloquea las cuotas mientras decide. |

### Regla de la fecha de pago

No hay fecha mínima fija de calendario (se permiten registros históricos legítimos). Un pago:

- no puede ser **futuro** (se compara con la fecha de hoy en `America/Lima`);
- no puede ser **más de un año anterior al vencimiento** de la obligación (casi siempre es un error de tipeo; el límite es relativo a cada obligación, no una fecha de calendario);
- en cuotas de préstamo, debe quedar **entre el pago de la cuota anterior y el de la siguiente**, y las cuotas se pagan en orden.

`corregir_pago` aplica las mismas reglas. Cubierto por pruebas (pago de 2019 aceptado; límites exactos; futuro rechazado).

### Cancelación de préstamos (alcance actual)

- Solo el asistente, con un motivo de 5 a 200 caracteres.
- Solo si el préstamo **no tiene ningún movimiento financiero**: ni pagos (vigentes o anulados) ni transacciones de pasarela de ningún estado. Si los tiene, se conserva su historial y la función responde `prestamo_con_movimientos`.
- Es lógica: el préstamo y sus cuotas quedan marcados (`cancelado_en`; el préstamo además `cancelado_por` y `cancelado_motivo`). Una cuota cancelada no se paga (`obligacion_cancelada`) ni el préstamo se edita (`prestamo_cancelado`).
- Queda auditada (fila de `historial` sobre el préstamo con quién, cuándo y el motivo) y nunca hay eliminación física: los clientes no tienen `DELETE` sobre `prestamos`.
- Se puede registrar de nuevo un préstamo igual a uno cancelado.
- **Fuera de alcance:** refinanciamiento y reestructuración. La interfaz para cancelar (botón, confirmación, motivo) se integra en la etapa 3.1.D; el contrato es `supabase.rpc('cancelar_prestamo', { p_id, p_motivo })`. Las vistas deberán excluir lo cancelado (`cancelado_en is null`).

Errores: el `message` es un código corto (`ya_pagado`, `cuota_anterior_pendiente`, `comprobante_repetido`, `fecha_invalida`, …) y el texto para la persona va en `hint`.

## Eliminaciones

- No hay borrado indiscriminado. El asistente solo puede eliminar obligaciones **Pendientes**, sueltas y sin rastro financiero. Las claves foráneas `ON DELETE RESTRICT` (`pagos`, `transacciones_pago`) impiden eliminar cualquier obligación con pagos o transacciones, **incluso con acceso total**.
- Esa eliminación queda en `historial` con la copia del registro eliminado (`detalle.antes`).
- Los pagos nunca se borran: se **anulan** (`anulado_en`, `anulado_por`, `anulado_motivo`) y el nuevo apunta al anterior.
- Los préstamos y sus cuotas no se eliminan desde el cliente. Cancelar un préstamo es una decisión de negocio pendiente (ver riesgos).
- Usuarios: `pagos.registrado_por` tiene clave foránea, así que **una cuenta que registró pagos no se puede borrar**: se bloquea (`banned_until`).

## Comprobantes

- **Un comprobante por pago.** Los pagos agrupados (un mismo voucher para varias obligaciones) **no forman parte del alcance actual**; si se necesitan, requerirán otro diseño (un pago de varias obligaciones).
- Bucket `vouchers` **privado**. Tipos: PDF, JPEG, PNG y WebP. **Límite: 10 MB** por archivo (la app ya reduce las fotos antes de subirlas; el tope existe sobre todo para PDF y como freno).
- Solo el asistente sube, con nombre `UUID.extensión`; ambos roles ven. No hay política de edición ni de borrado: un comprobante subido es inmutable; los huérfanos los limpia el servidor con la llave de servicio.
- Acceso **solo por URL firmada** de corta duración: `createSignedUrl(ruta, 120)` (recomendado ≤ 2 minutos). La duración la fija quien la pide; no se puede forzar desde la base, así que es una regla del código cliente.
- El tipo MIME y el tamaño los aplica la API de Storage a partir de la configuración del bucket (no son verificables con las pruebas SQL).
- **Huella (`comprobante_hash`)**: SHA-256 del archivo calculado por el cliente. Regla de negocio: *cada pago necesita su propio voucher*. Limitaciones: el servidor no puede verificarla contra el archivo; una foto recomprimida, recortada o un PDF distinto del mismo voucher da otra huella; y un mismo voucher legítimo que cubra dos obligaciones (una transferencia que paga dos recibos) sería rechazado. **Detecta el reuso del mismo archivo; no es una garantía antifraude** y no es la clave de idempotencia de un pago.

## Auditoría

`historial` lo escriben disparadores de la base (`auditar()`), no el cliente. Cada fila guarda usuario (`auth.uid()`), rol, operación, entidad, id de la entidad, fecha y, en `detalle`, solo los campos que cambiaron. Se audita: obligaciones sueltas, préstamos, pagos (registro y anulación), proveedores, medios de pago, datos privados del medio (solo que cambiaron), transacciones y preferencias. No se copian `recibos.pago`, `legacy_pago` ni el secreto del medio de pago. Nadie con rol de aplicación puede insertar, editar ni borrar `historial`; solo lo lee el gerente. Las operaciones hechas con llave de servicio o por un administrador aparecen como perfil `Sistema`. Las cuotas de un préstamo no generan filas propias (las cubre la fila del préstamo).

## Medios de pago

Visible: alias, tipo, marca, últimos cuatro, referencia, estado, predeterminado. Nunca PAN ni CVV ni credenciales: `alias` y `referencia` rechazan 5 dígitos seguidos y 13 o más dígitos en total (aunque vengan con espacios o guiones). La referencia del proveedor de pagos vive en `medios_pago_secreto`, sin políticas ni permisos para la app. **No existe ninguna función que "vincule" tarjetas: nada simula una vinculación exitosa.**

## Revisión de seguridad y lo que sigue abierto en la base real

Las migraciones borran las políticas antiguas de las tablas que gestionan y las de Storage que mencionan `vouchers`, recortan permisos de tabla/columna/función, fijan `search_path` en las funciones `SECURITY DEFINER` y dejan el bucket privado. **No pueden saber** qué más hay en la base real. Por eso existe `select * from public.verificar_seguridad();` (solo administrador, no modifica nada). Ejecutarla tras aplicar y revisar cada fila:

| Hallazgo | Qué significa |
|---|---|
| `tabla_sin_rls`, `permiso_anon_en_tabla` | Una tabla de `public` sin RLS o con permisos para `anon`. |
| `politica_permisiva_publica` | Política para `anon`/`public` o con `using (true)`. |
| `politica_storage_sin_bucket` | Política de `storage.objects` que no restringe por bucket: **aplicaría también a `vouchers`**. No se borra a ciegas (podría ser de otro bucket legítimo): se decide a mano. |
| `bucket_publico`, `funcion_ejecutable_por_anon` | Bucket público o función que `anon` puede ejecutar. |
| `tabla_no_gestionada` | Tabla que este repositorio no define (p. ej. `push_suscripciones`, `reportes_enviados`). |

### `push_suscripciones` (rama de avisos): situación

Su SQL en la rama `feat/avisos-push` crea la tabla con RLS activado **y sin políticas**, pensada solo para la llave de servicio. No se asume que la base remota esté así: puede no haberse ejecutado tal cual, haber recibido políticas después, o conservar los permisos por defecto de Supabase para `anon` y `authenticated` (RLS sin políticas los bloquea, pero un permiso de más es un riesgo si alguien crea una política). Esta etapa **no la modifica**; `verificar_seguridad()` la lista como `tabla_no_gestionada` y marca si tiene permisos de `anon` o políticas abiertas. La rama de avisos debe incorporar su propia migración que cree la tabla con `revoke all ... from anon, authenticated` y RLS por `auth.uid()` o solo servicio.

**Etapa 3.3:** la migración 8 ya la cierra (solo servicio) y la migración 11 la adapta a Web Push: suscripciones por
usuario, confirmación y registro de envíos en `push_envios`, todo mediante funciones solo para `service_role`. Se eligió
«solo servicio» en vez de políticas por `auth.uid()`: el servidor valida la sesión y el rol, y las funciones lo vuelven a
comprobar. Detalle: [`docs/backend/avisos-push.md`](../docs/backend/avisos-push.md).

### Funciones y permisos (verificado en pruebas)

- `anon` no puede ejecutar ninguna función de `public`. `authenticated` solo `rol_actual` y las cinco RPC (que validan el rol dentro). Las funciones de auditoría, autoría y verificación no son ejecutables por la app.
- Toda función `SECURITY DEFINER` fija `search_path = pg_catalog, public, pg_temp` y califica `auth.*` y `storage.*`.
- `medios_pago_secreto`: RLS sin políticas y sin permisos para `anon`/`authenticated`.
- Permisos de columna exactos (la prueba compara contra la lista esperada): `recibos` solo `codigo, concepto, empresa, fecha_limite, igv, monto, proveedor_id, tipo, titular` (+`id` al insertar); sin `TRUNCATE` ni `REFERENCES` para nadie, y `DELETE` solo sobre `recibos`.
- Storage: exactamente dos políticas (`vouchers_ver`, `vouchers_subir`).
- Usuario sin perfil, con rol inválido (`superadmin`, `Gerente` con mayúscula), bloqueado, dado de baja o con rol puesto en `user_metadata`: sin acceso. Un cambio de rol rige de inmediato.

## Pruebas

```powershell
npm run test:db
```

`@electric-sql/pglite` está fijado en `0.6.3` como dependencia de desarrollo.

Ejecutan las migraciones en PostgreSQL real (PGlite) con los roles y esquemas `auth`/`storage` de Supabase **emulados**. Cubren: anónimo, lecturas y escrituras por rol, no elevación, pagos, duplicados, correcciones, eliminaciones, préstamos, comprobantes (políticas), medios de pago y auditoría, más la idempotencia y la migración de datos antiguos. **No cubren**: GoTrue/JWT reales, la API de Storage (MIME, tamaño, URL firmadas), PostgREST, concurrencia real ni `SET ROLE` desde `authenticator`. Hay que repetir lo esencial contra un proyecto Supabase de pruebas antes de producción.

## Qué cambia para el frontend (cuando se conecte, no en esta etapa)

- Pagos, correcciones y préstamos por `supabase.rpc(...)`; ya no se sincroniza el estado completo ni se escribe `estado`/`pago` directo.
- Los vouchers no se pueden borrar desde el cliente; se leen con URL firmadas.
- `recibos.pago` ya no se actualiza: leer `pagos` (vigentes: `anulado_en is null`).
- `restablecerDemo` y la sincronización por diferencias no pueden existir contra una base real.
- Contratos de integraciones futuras: [`docs/backend/contratos.md`](../docs/backend/contratos.md).
