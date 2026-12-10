# Pagos Castillo

Aplicación en React, Vite y Tailwind CSS con Supabase. **Etapa actual: 3.1.C** — el ingreso ya es real (Supabase Auth); los módulos financieros se conectan a la base en la etapa 3.1.D.

## Ejecutar

```sh
npm install
cp .env.example .env.local   # completar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (solo claves públicas)
npm run dev
```

Se ingresa con **correo y contraseña** de una cuenta de Supabase con perfil `gerente` o `asistente`. No hay PIN, registro público ni modo demostración. Crear las cuentas y asignar roles: [`docs/backend/autenticacion.md`](docs/backend/autenticacion.md). Sin las variables de Supabase, la pantalla de ingreso muestra un error de configuración.

Mientras la integración de datos no esté lista (`src/config/integracion.js`), una cuenta autenticada ve el armazón y la navegación de su perfil, pero los módulos financieros indican que se conectan en la siguiente etapa y no muestran ni modifican datos locales.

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
