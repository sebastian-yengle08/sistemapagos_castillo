# Evidencia redactada: etapa 3.3.2

Sin datos reales, respaldos, identificadores, credenciales ni comprobantes. El SHA del commit probado y sus resultados están en la descripción del PR de esta etapa.

Leyenda: **Verificado** (ejecutado contra el sistema real o el repositorio), **Simulado** (ejecutado sobre una copia local con PGlite), **Pendiente** (no ejecutado todavía).

## A. Pruebas del repositorio (Verificado, local)

Desde una copia limpia del commit, con Node y `npm ci`:

| Comando | Resultado esperado |
|---|---|
| `npm test` | `fail 0` |
| `npm run test:db` | `fail 0` (PGlite) |
| `npm run build` | código de salida 0 |
| `git diff --check origin/main HEAD` | sin salida |

## B. Migraciones 1 a 12 sobre una copia del esquema de producción (Simulado)

**Receta de reproducción.** El respaldo y el script quedan fuera de GitHub. El respaldo contiene datos reales, y el script lee rutas y nombres de ese respaldo.

1. **Entrada:** carpeta de respaldo privada con:
   - esquema `public`;
   - datos de `public` (COPY);
   - metadatos de Storage;
   - cuentas sin contraseñas (id, rol en `app_metadata`).

   Antes de usarla, comprobar sus huellas con `sha256sum -c SHA256SUMS`.
2. **Armazón:** el mismo de `supabase/tests/seguridad.pglite.mjs`:
   - roles `anon`, `authenticated` y `service_role` (este con `bypassrls`);
   - `auth.users` y `auth.uid()` leyendo `request.jwt.claims`;
   - `storage.buckets` y `storage.objects` con RLS.
3. **Carga:**
   - De la definición de esquema del respaldo, solo las sentencias de `"public"`. Se excluyen `storage`, extensiones, publicaciones y privilegios de `supabase_admin`.
   - El estado de contención actual: sin la política anónima eliminada.
   - Las filas de datos, como INSERT.
   - Los metadatos de bucket y objetos, solo en el Storage emulado.
4. **Línea base:** conteos y una instantánea de `recibos` ordenada por `id`, con todas sus columnas y `pago::text`.
5. **Migración:** ejecutar en orden alfabético cada archivo de `supabase/migrations/*.sql`. El primer error detiene la prueba.
6. **Aserciones** (todas deben cumplirse):

   | # | Aserción | Resultado obtenido |
   |---|---|---|
   | 1–7 | Conteo después = conteo antes en `recibos`, `prestamos`, `reportes_enviados`, `push_suscripciones`, objetos de Storage y recibos con pago; `historial` después ≥ antes | Cumple |
   | 8 | Instantánea de `recibos` idéntica, incluido el `pago` jsonb | Cumple |
   | 9 | `select * from verificar_seguridad()` devuelve 0 filas | Cumple |
   | 10 | El bucket de comprobantes tiene `public = false` | Cumple |
   | 11 | No queda en `public` ninguna política heredada de acceso abierto | Cumple |
   | 12–17 | Con `set role anon` y sin claims, `select` sobre `recibos`, `prestamos`, `historial`, `pagos`, `reportes_enviados` y `push_suscripciones` devuelve 0 filas o error | Cumple |
   | 18–19 | Con `set role authenticated` y los claims de cada cuenta (gerente y asistente), `count(*)` de `recibos` = conteo base | Cumple |
   | 20 | Volver a aplicar las 12 migraciones no cambia los conteos | Cumple |
   | — | La segunda aplicación completa termina sin errores | Cumple |

   Además se ejecutó `verificar_migracion_pagos()`:
   - Se migró 1 recibo con pago en json, y existe 1 pago.
   - Los siete chequeos de inconsistencia dieron 0: montos o fechas ilegibles, pagado sin pago, pendiente con pago, pagos sin comprobante, comprobantes sin archivo y monto distinto.
7. **Resultado:** 0 fallos. Última ejecución: 2026-12-11, sobre los archivos de migración de este PR.

## C. Ensayo de restauración de base de datos (Simulado)

Tras migrar, se restauró el estado previo desde el respaldo con el mismo script. Conteos, recibos y políticas quedaron iguales al respaldo. Ese ensayo restauraba metadatos de Storage directamente, cosa que el procedimiento vigente (§5.3) **prohíbe**; por eso no valida la restauración de Storage.

**Pendiente:** ensayo de restauración de Storage por la API oficial, con bucket privado, en un entorno aislado.

## D. Intervenciones ya realizadas en producción (Verificado)

- Política anónima abierta sobre la tabla de reportes: eliminada.
- Registro público de Auth: desactivado.
- Bucket de comprobantes: pasado a privado manualmente. Comprobado: sigue privado, los archivos se conservan, la URL pública responde con error y la aplicación desplegada ya no muestra las imágenes (miniatura y vista ampliada). Impacto aceptado hasta desplegar la versión con URL firmadas. No se revierte.
- Vercel: reconfirmado con `vercel project inspect` que el proyecto no está conectado a GitHub.
- Supabase CLI 3.5.0: sintaxis de `--remote=<ref|branch|url>` comprobada con `--help` en `migration list`, `migration repair` y `db push`.

## E. Pendiente

- Mecanismo verificado de suspensión de escrituras (§5.1): hasta tenerlo, la intervención es NO-GO.
- Verificaciones en Supabase real tras el despliegue (§6).

## F. Límites de PGlite

No valida GoTrue (inicio de sesión), PostgREST, la API de Storage (URLs firmadas, tipos MIME, tamaño) ni concurrencia real.
