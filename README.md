# Pagos Castillo · Prototipo Sprint 2

Aplicación de demostración en React, Vite y Tailwind CSS. Los datos de prueba se guardan en este navegador bajo una clave local independiente. Los datos previos y la configuración de Supabase no se utilizan durante esta demostración.

## Ejecutar

```sh
npm install
npm run dev
```

Abrir la dirección indicada por Vite. Los dos perfiles usan el mismo conjunto local de datos, de modo que se puede salir y volver a entrar con el otro PIN.

| Perfil | PIN de demostración |
| --- | --- |
| Asistente | 1234 |
| Gerente | 4321 |

En Configuración se pueden restablecer los datos de prueba. La información local permanece tras recargar, pero no se comparte entre dispositivos o navegadores.

Para un pago manual, adjuntar una imagen como voucher. Para un pago simulado, registrar o seleccionar un proveedor con datos de destino y configurar un método ficticio desde el perfil gerente. La operación ofrece resultados aprobado, rechazado y en procesamiento, que se puede resolver desde los controles de demostración.

Estadísticas y reportes agrupan por fecha de vencimiento como criterio provisional. El PDF se genera y descarga en el navegador. El envío por correo y las notificaciones son simulados. No se realizan cargos reales.

## Verificación

```sh
node --test src/data/demoRules.test.js
npm run build
```
