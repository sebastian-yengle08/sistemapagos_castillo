# Compatibilidad con el esquema heredado (etapa 3.1.D)

**Estado: compatibilidad demostrada solo contra una reconstrucción** del esquema anterior (rama `feat/avisos-push`: `schema.sql`, `push.sql`, políticas de `acceso.sql`), con datos sintéticos. **No** contra el Supabase remoto real: nadie ha inspeccionado su esquema. No se declara compatible hasta hacerlo.

## Qué agregan realmente las migraciones a las tablas heredadas

`create table if not exists` no modifica una tabla existente; por eso lo que importa son los `alter`, índices, restricciones y políticas:

| Tabla heredada | Qué se le agrega (todo aditivo) |
|---|---|
| `recibos` | columnas `concepto`, `proveedor_id`, `creado_por`, `cancelado_en`; `id` con valor por defecto; índice único `(prestamo_id, cuota)`; restricciones `*_chk` (`not valid`: no se revalidan filas viejas); disparadores de versión y auditoría; RLS y permisos por columna. `pago` (jsonb) **se conserva**. |
| `prestamos` | `creado_por`, `cancelado_en/por/motivo`; `id` por defecto; restricción de valores; disparadores. |
| `historial` | `usuario_id`, `entidad`, `entidad_id`, `operacion`, `detalle`; el check de `perfil` admite también `'Sistema'`. Filas viejas intactas. |
| `reportes_enviados`, `push_suscripciones` | Migración 8: se crean solo si faltan; se **preservan** filas y columnas; se eliminan **políticas** abiertas (anon / "acceso" `using (true)`); el gerente solo lee `reportes_enviados`; `push_suscripciones` queda solo para el servidor. |
| `storage.objects` / bucket `vouchers` | Se eliminan las políticas del prototipo y de `acceso.sql` que mencionan `vouchers`; el bucket pasa a privado. Los archivos **no se tocan**. |

Posibles fallos **ruidosos** (la sentencia se detiene sin cambiar nada): códigos de recibo repetidos (índice único de la 1), cuotas duplicadas del mismo préstamo (índice de la 3), correlativos de préstamo repetidos. Se detectan antes con las consultas de abajo.

## Resultado de las pruebas (PGlite, `npm run test:db`)

- **Escenario A, instalación limpia:** todas las tablas creadas, `verificar_seguridad()` sin hallazgos, reportes/push cerrados.
- **Escenario B, actualización desde el esquema heredado** (políticas abiertas, bucket público, `recibos.pago` jsonb, préstamo con cuotas, historial, reportes y suscripción de ejemplo): registros y relaciones idénticos antes y después; pagos legibles migrados a `pagos` (el ilegible se reporta, no se inventa); `recibos.pago` intacto; anon sin acceso a nada; bucket privado; las RPC (`registrar_pago` sobre cuota heredada, `crear_prestamo`) funcionan; repetir las migraciones no cambia nada.
- Límite: PGlite no es GoTrue/PostgREST/Storage API. La verificación real (login, JWT, PostgREST, URL firmadas) sigue pendiente de un Supabase de pruebas.

## Qué necesito del propietario (solo lectura, sin datos personales ni financieros)

Ejecutar en el **SQL Editor** del proyecto remoto y enviar el resultado (solo estructura; ninguna consulta devuelve filas de negocio):

```sql
-- 1) Tablas y columnas
select table_name, column_name, data_type, is_nullable, column_default
  from information_schema.columns where table_schema = 'public' order by table_name, ordinal_position;
-- 2) Restricciones e índices
select conrelid::regclass as tabla, conname, pg_get_constraintdef(oid) from pg_constraint where connamespace = 'public'::regnamespace;
select tablename, indexname, indexdef from pg_indexes where schemaname = 'public';
-- 3) RLS y políticas (public y storage)
select schemaname, tablename, policyname, roles, cmd, qual, with_check from pg_policies where schemaname in ('public','storage');
select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r';
-- 4) Permisos de anon y authenticated
select grantee, table_name, privilege_type from information_schema.role_table_grants
 where table_schema = 'public' and grantee in ('anon','authenticated');
-- 5) Bucket
select id, public, file_size_limit, allowed_mime_types from storage.buckets;
-- 6) Funciones y disparadores
select proname from pg_proc where pronamespace = 'public'::regnamespace;
select tgrelid::regclass, tgname from pg_trigger where not tgisinternal;
-- 7) Cuentas y roles (sin correos completos ni contraseñas)
select left(email, 2) || '***' as cuenta, raw_app_meta_data ->> 'rol' as rol, banned_until is not null as bloqueada from auth.users;
-- 8) Conteos (sin contenido)
select (select count(*) from recibos) recibos, (select count(*) from prestamos) prestamos, (select count(*) from historial) historial,
       (select count(*) from recibos where pago is not null) con_pago, (select count(*) from storage.objects where bucket_id = 'vouchers') comprobantes;
-- 9) Duplicados que harían fallar índices únicos (solo conteos)
select count(*) from (select lower(replace(codigo,' ','')) from recibos where prestamo_id is null group by 1 having count(*) > 1) x;
select count(*) from (select prestamo_id, cuota from recibos where prestamo_id is not null group by 1,2 having count(*) > 1) x;
select count(*) from (select correlativo from prestamos group by 1 having count(*) > 1) x;
```

Además, en el panel: **Authentication → Providers → Email**: ¿está activado «Allow new users to sign up»? y **Storage → vouchers**: ¿es público?

Y confirmar por escrito: **¿hay datos reales que deban conservarse?** (si es sí: antes, un respaldo completo —*Database → Backups* o `pg_dump`— y exportar el bucket `vouchers`).

## Si se confirma exposición

Medida de contención propuesta (**requiere autorización; no se aplica sola**): ejecutar en el remoto solo las sentencias de cierre, sin las migraciones de datos: `drop policy` de las políticas `prototipo %`, `acceso %` y las de Storage sobre `vouchers`; `update storage.buckets set public = false where id = 'vouchers'`; desactivar el registro público. No se usa el remoto para pruebas financieras mientras exista la exposición.

## Procedimiento recomendado para el entorno definitivo

1. Respaldo completo y exportación del bucket.
2. Ejecutar las consultas de arriba y comparar con las migraciones.
3. Aplicar 1 → 8 primero en un proyecto o rama de pruebas con una copia del esquema; correr `select * from verificar_migracion_pagos();` y `select * from verificar_seguridad();`.
4. Con resultados limpios y autorización expresa, aplicar en el definitivo y repetir ambas verificaciones.

## Estructuras para futuras integraciones

`reportes_enviados` y `push_suscripciones` se preservan (no se eliminan ni reemplazan). Destinatario de reportes: propuesta a confirmar al implementarlos: `preferencias.correo_reportes` (editable por el gerente) como fuente principal y `REPORT_TO` solo como respaldo si está vacío. Referencias recuperables en `feat/avisos-push`: `api/reporte-mensual.js`, `api/_lib/reporte.js`, `api/avisos-push.js`, `public/sw.js`. Ambas funciones de servidor deberán leer los pagos y obligaciones del esquema nuevo y verificar el rol contra la base (no solo `app_metadata` del token).
