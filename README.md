# Pagos Castillo

Sistema web de gestión de obligaciones y pagos empresariales, desarrollado con React, Vite, Tailwind CSS y Supabase.

## Funcionalidades

- Autenticación y control de acceso por roles: gerente y asistente.
- Gestión de obligaciones, proveedores y préstamos.
- Registro de pagos manuales con comprobantes.
- Seguimiento de vencimientos y centro de notificaciones.
- Panorama financiero y reportes mensuales en PDF.
- Envío de reportes por correo electrónico.
- Notificaciones Web Push al dispositivo.
- Administración de tarjetas de crédito y débito para futuros pagos mediante pasarela.
- Interfaz responsive con temas claro y oscuro.

Tras la presentación del prototipo del 10 de diciembre de 2026 se retiró el módulo Calendario y se limitó la futura pasarela a tarjetas. Los vencimientos y los pagos manuales se conservan.

## Requisitos previos

- Git.
- Node.js 20.19 o posterior de la serie 20, o 22.12 o posterior.
- Docker Desktop instalado y ejecutándose.
- Conexión a Internet para la instalación inicial.

## Instalación y ejecución local

Clona el repositorio:

```powershell
git clone https://github.com/sebastian-yengle08/sistemapagos_castillo.git
cd sistemapagos_castillo
```

Desde la raíz del proyecto, ejecuta:

```powershell
npm ci
npm run setup:local
npm run dev
```

Si PowerShell bloquea `npm.ps1`, utiliza `npm.cmd` en lugar de `npm`.

El comando `npm run setup:local` se encarga de:

- Validar los requisitos del entorno.
- Iniciar Supabase local mediante la CLI 3.5.0.
- Aplicar las migraciones pendientes.
- Generar los archivos de entorno necesarios.
- Crear o reutilizar las cuentas sintéticas.
- Preparar los datos de demostración.
- Mostrar las credenciales locales de gerente y asistente.

Abre la dirección indicada por Vite, normalmente `http://localhost:5173`.

La primera ejecución puede tardar varios minutos debido a la descarga de las imágenes de Docker.

## Prueba local de navegación

Con el entorno sintético preparado mediante `npm run setup:local`, inicia Vite en otra terminal con `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`. Después ejecuta:

```powershell
npx playwright install chromium
npm run test:e2e
```

La prueba requiere exclusivamente la aplicación en `http://127.0.0.1:5173` y Supabase local en `http://127.0.0.1:55321`. Lee las cuentas sintéticas de `.env.test.local`, rechazando otros destinos y correos, e intercepta el tráfico fuera de esos dos orígenes. No guarda credenciales ni sesiones. Playwright 1.66.0 es una dependencia de desarrollo fijada; la instalación de Chromium se realiza una vez y no se incluye en el repositorio.

## Credenciales locales

Las credenciales de prueba se muestran en la terminal después de ejecutar:

```powershell
npm run setup:local
```

También pueden consultarse en `.env.test.local`.

Cada entorno local dispone de sus propias cuentas sintéticas. No es necesario solicitar credenciales a otro integrante ni utilizar cuentas de producción.

Los archivos `.env.local` y `.env.test.local` no se versionan ni se sobrescriben. Si ya existen, pero no corresponden a la instancia local, el comando se detiene para evitar conexiones accidentales a bases de datos remotas.

## Detener el entorno

Para detener Vite, pulsa `Ctrl + C` en su terminal.

Para detener Supabase sin eliminar los datos locales:

```powershell
npx supabase@3.5.0 stop
```

Para volver a iniciar el proyecto:

```powershell
npm run setup:local
npm run dev
```

## Roles del sistema

| Funcionalidad | Gerente | Asistente |
|---|---|---|
| Consultar obligaciones | Sí | Sí |
| Registrar obligaciones | No | Sí |
| Registrar pagos manuales | No | Sí |
| Gestionar proveedores y préstamos | No | Sí |
| Consultar medios de pago activos | Sí | Sí |
| Administrar medios de pago | Sí | No |
| Consultar panorama financiero | Sí | No |
| Generar reportes financieros | Sí | No |
| Configurar preferencias generales | Sí | No |
| Recibir notificaciones | Sí | Sí |

## Base de datos

El entorno local utiliza Supabase con autenticación, políticas RLS, funciones SQL, auditoría y almacenamiento privado de comprobantes.

Documentación:

- [Configuración y migraciones de Supabase](supabase/README.md)
- [Contratos del backend](docs/backend/contratos.md)
- [Autenticación](docs/backend/autenticacion.md)

Las migraciones no se aplican automáticamente al proyecto remoto.

## Reportes mensuales por correo

El servidor genera el reporte del mes anterior para enviarlo al correo configurado por el gerente.

La programación contempla el primer día de cada mes según America/Lima y reintentos controlados durante los días 2 y 3. El gerente también puede solicitar envíos manuales.

El envío real requiere configuración SMTP adicional. La instalación local básica no configura credenciales de Gmail.

Consulta la [documentación de reportes automáticos](docs/backend/reportes.md).

## Notificaciones Web Push

El sistema permite enviar avisos a los dispositivos activados cuando una obligación vence en el día.

El horario previsto es a las 09:00, según America/Lima.

Las notificaciones requieren claves VAPID, un navegador compatible y autorización del usuario. En iOS y iPadOS se requiere una versión compatible y la instalación de la aplicación en la pantalla de inicio.

La ejecución automática en producción está pendiente de configurar mediante Vercel Cron.

Consulta la [documentación de notificaciones Web Push](docs/backend/avisos-push.md).

## Estado de las integraciones externas

- **Pagos directos:** integración con la pasarela pendiente. Los medios registrados son informativos y todavía no están vinculados.
- **Correo electrónico:** implementado y validado mediante transporte SMTP simulado; pendiente de validación real.
- **Web Push:** implementado y validado con recepción real en Chrome de escritorio con la pestaña cerrada. Requiere configuración adicional para probarlo localmente.
- **Producción:** pendiente de migración y validación final.

Estas limitaciones no impiden probar las funcionalidades principales del sistema en local.

## Verificación

```powershell
npm test
npm run test:db
npm run build
```

- `npm test`: pruebas unitarias, estáticas y con dobles de Supabase.
- `npm run test:db`: pruebas SQL de seguridad e integridad mediante PGlite.
- `npm run build`: compilación de producción.

Las pruebas con dobles no sustituyen las pruebas de integración contra una instancia real de Supabase.

## Seguridad

No incluir en el repositorio:

- Archivos de entorno con credenciales.
- Contraseñas de usuarios.
- Claves privadas VAPID.
- Credenciales SMTP.
- Claves privadas de Supabase.
- Credenciales de pasarelas de pago.

Utilizar exclusivamente cuentas y datos sintéticos durante el desarrollo local.
