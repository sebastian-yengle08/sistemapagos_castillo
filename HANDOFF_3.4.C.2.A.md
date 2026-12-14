# HANDOFF 3.4.C.2.A — Gestión administrativa de tarjetas y proveedores

## Alcance

El asistente registra y edita proveedores con documento, correo y teléfono opcionales, y puede desactivarlos o reactivarlos. Los registros anteriores y sus obligaciones se conservan. Una obligación nueva o una reasignación no puede vincularse a un proveedor inactivo; las obligaciones ya asociadas siguen editándose y pagándose. El gerente consulta proveedores y administra los metadatos de tarjetas, su estado administrativo y la tarjeta predeterminada. El asistente no administra tarjetas. Estar activa no significa que una tarjeta esté vinculada ni autorizada para pagos.

La etapa no captura PAN, CVV ni credenciales financieras, ni implementa vinculación ni tokenización ficticia. Los destinos financieros heredados se conservan, pero `referencia` y `celular` dejan de ser accesibles a clientes; `telefono` es un dato de contacto, no un destino de pago.

## Archivos

- `src/pages/AdministracionDemoPages.jsx`, `ReciboFormPage.jsx`, `MediosPage.jsx`: gestión y aclaraciones de interfaz.
- `src/data/operaciones.js`: campos públicos explícitos y escrituras de proveedores.
- `supabase/migrations/20261214000015_proveedores_administracion.sql`: campos, restricciones, permisos, consulta segura de historial y control de proveedor activo.
- `supabase/tests/seguridad.pglite.mjs`, `e2e/proveedores-medios-admin.mjs`, `e2e/administracion-supabase-aislado.mjs`: verificaciones.
- `docs/backend/historial-3.4.C.2.A.md` y `evidencias/etapa-3.4.C.2.A/`: decisión de privacidad y capturas sintéticas.

## Migración y despliegue

La migración `20261214000015` sigue a `20261210000012` en `main` y tiene un identificador distinto y posterior a las migraciones `20261211000013` y `20261213000014` de los PR #10 y #11. Se validó en una instancia local aislada; **no se aplicó a producción**. Si esos PR se integran después de que `00015` ya esté aplicada, sus migraciones anteriores quedarán pendientes fuera de orden: antes de cualquier despliegue debe definirse y ensayarse un procedimiento compatible con el historial de migraciones del entorno, sin repararlo ni alterarlo a ciegas.

Para un despliegue eventual autorizado: respaldar y comprobar el destino y su historial; revisar el plan de migraciones y dependencias, incluida la integración posterior de #10/#11; ensayar primero en una copia aislada; aplicar la migración mediante el procedimiento aprobado del proyecto; verificar permisos y funcionamiento; y solo entonces publicar el frontend que requiere las nuevas columnas. Coordinar la ventana: el código anterior usa `select('*')` sobre proveedores y dejará de funcionar tras restringir columnas, mientras que el frontend nuevo requiere las columnas nuevas. No se autorizó ningún despliegue en esta etapa.

## Historial y privacidad

La tabla conserva el historial original. `historial_seguro()` verifica el rol vigente de gerente y devuelve el detalle con `referencia` y `celular` retirados de `antes` y `despues` para proveedores. El asistente y el anónimo no pueden ejecutarla. El acceso directo a `historial.detalle` se restringe: los consumidores externos deben migrar a la RPC. La sanitización depende del formato actual de `auditar()` y debe revisarse si aparecen nuevas ubicaciones para datos financieros. El servicio conserva su acceso administrativo. No se encontraron consumidores de `historial.detalle` en #10/#11. La ruta visual de historial no estaba conectada en la base de esta rama; la consulta segura se verificó por RPC. Detalle: `docs/backend/historial-3.4.C.2.A.md`.

## Validación

- `npm run test:db`: **61/61**, en PostgreSQL emulado PGlite; incluye compatibilidad histórica, RLS, datos sensibles y regresión del historial.
- `node --test src/data/operaciones.test.js src/utils/validacion.test.js`: **4/4**.
- Supabase Auth, PostgREST y Storage reales locales, instancia aislada en puertos 566xx con cuentas y datos sintéticos: alta y edición, persistencia, desactivación/reactivación, bloqueo de asociación nueva, edición y pago manual de una obligación histórica, permisos de ambos roles, tarjeta predeterminada y consulta sanitizada: **aprobados**. La instancia se detuvo y conservó sus datos sintéticos.
- Chromium real conectado a esa instancia: directorio, ficha, alta, edición, desactivación/reactivación, selector y medios; gerente y asistente, escritorio y móvil, claro y oscuro. Sin errores de consola ni desbordamiento horizontal en las vistas capturadas. Las 40 capturas en `evidencias/etapa-3.4.C.2.A/` contienen únicamente datos sintéticos.
- `npm run build`: correcto; persiste el aviso previo de chunk superior a 500 kB. `git diff --check`: correcto.

## Integración y riesgos

Los PR #10 y #11 permanecen en borrador. El #11 modifica `MediosPage.jsx`, rutas y otras pantallas: al integrar debe conciliarse su flujo de reserva con las aclaraciones administrativas y los cambios de #13, sin duplicar funcionalidades. Las migraciones de pagos son cronológicamente anteriores a la de este PR; no hay colisión de versiones, pero el orden de aplicación necesita el procedimiento señalado arriba. El acceso a `historial.detalle` y a los destinos financieros heredados cambia para clientes, aunque los datos siguen en la base.

La vinculación, autorización, reutilización y desvinculación financiera real corresponden a 3.4.C.2.B y dependen de la respuesta comercial y las capacidades autorizadas de Mercado Pago. La PoC sandbox de los PR de pagos no demuestra vinculación reutilizable ni habilita cobros reales.

## Eventual reversión

No eliminar columnas, registros ni historial para revertir. Una reversión requiere evaluar primero qué clientes y datos ya dependen de las nuevas columnas y controles; preparar y probar una migración compensatoria y una versión compatible del frontend en un entorno aislado, con respaldo y revisión de permisos. No restaurar acceso a referencias financieras ni a `historial.detalle` sin una alternativa que mantenga su protección. Coordinar cualquier reversión con las migraciones y operaciones de #10/#11 y con el historial real del entorno.
