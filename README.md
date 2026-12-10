# Pagos Castillo

Aplicación en React, Vite y Tailwind CSS con Supabase.

## Ejecutar

Requisitos: Node.js 20.19 o posterior de la serie 20, o 22.12 o posterior; Docker Desktop instalado y ejecutándose.
Desde la raíz del proyecto, en PowerShell u otra terminal:

```powershell
npm ci
npm run setup:local
npm run dev
```

Si PowerShell bloquea `npm.ps1`, usa los mismos comandos con `npm.cmd` en lugar de `npm`.

El segundo comando inicia Supabase local con la CLI fijada, aplica migraciones pendientes, prepara datos sintéticos y muestra las cuentas locales de gerente y asistente. Los archivos `.env.local` y `.env.test.local` no se versionan ni se sobrescriben. Si ya existen pero no corresponden a la instancia local, el comando se detiene para que revises su configuración.

Abre la dirección indicada por Vite. Para volver a consultar las credenciales sintéticas, ejecuta `npm run setup:local` de nuevo o abre `.env.test.local` localmente. Para detener Supabase sin borrar sus datos: `npx supabase@3.5.0 stop`. La aplicación no habilita pagos directos ni envíos externos.

## Base de datos

Migraciones, permisos, funciones, auditoría y pruebas: [`supabase/README.md`](supabase/README.md) y [`docs/backend/contratos.md`](docs/backend/contratos.md). Nada se aplica al proyecto remoto de forma automática.

## Reporte mensual por correo

El servidor envía el reporte del mes anterior al correo configurado por el gerente (Vercel Cron, día 1 en Lima) y el gerente puede pedir un envío desde Reportes. Estados, seguridad, prueba local y activación: [`docs/backend/reportes.md`](docs/backend/reportes.md).

## Avisos en el dispositivo (Web Push)

El día en que vence una obligación, los dispositivos activados en Configuración › Notificaciones reciben un aviso aunque la aplicación esté cerrada (hora fija: 09:00 en Lima). Seguridad, compatibilidad, pruebas y activación: [`docs/backend/avisos-push.md`](docs/backend/avisos-push.md).

## Verificación

```sh
npm test            # pruebas unitarias, con doble de Supabase y estáticas (node --test)
npm run test:db     # pruebas SQL de seguridad e integridad (PGlite)
npm run build
```

Las pruebas con doble **no** sustituyen a las pruebas contra un Supabase real; la lista de lo pendiente está en `docs/backend/autenticacion.md`.
