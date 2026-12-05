# Despliegue de Comercial Melissa (Supabase + Vercel)

Esta guía deja la tienda en línea. Los pasos de cuentas y claves los haces tú: nada de esto se hace desde el código.

## Antes de empezar

- La app vive en la carpeta `comercial-melissa/` del repositorio, no en la raíz.
- **Sin Supabase configurado, en producción la tienda NO acepta pedidos** (responde "Los pedidos todavía no están activados"). Es a propósito: sin base de datos, los pedidos se perderían al reiniciar el servidor.
- Los datos del negocio (WhatsApp, Yape, cuenta) los entrega Erika. Si quedan vacíos, la pantalla no los inventa.

## 1. Supabase (base de datos)

1. Crea un proyecto en supabase.com. Para Perú conviene la región más cercana (São Paulo).
2. Abre **SQL Editor** y ejecuta, en este orden, el contenido de:
   1. `supabase/migrations/0001_pedidos.sql`
   2. `supabase/migrations/0002_inventario.sql`
3. En **Project Settings → API** copia:
   - **Project URL** → será `SUPABASE_URL`
   - **service_role key** → será `SUPABASE_SERVICE_ROLE_KEY`

> La `service_role` es SECRETA: salta todas las reglas de la base. Solo va en las variables de Vercel, nunca en el código, en chats ni en variables que empiecen con `NEXT_PUBLIC_`.

Las tablas tienen RLS activado y sin políticas: el navegador no puede leerlas ni escribirlas, solo el servidor.

## 2. Vercel (sitio)

1. En vercel.com elige **Add New → Project** e importa el repositorio.
2. En **Root Directory** escribe `comercial-melissa`. (Framework: Next.js, se detecta solo.)
3. En **Environment Variables** agrega, para Production:

| Variable | Valor |
|---|---|
| `PANEL_CLAVE` | Clave larga para entrar al panel (8 caracteres o más; mejor 16+) |
| `SUPABASE_URL` | La URL de tu proyecto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | La clave `service_role` |
| `NEXT_PUBLIC_WHATSAPP` | WhatsApp del negocio (lo da Erika) |
| `NEXT_PUBLIC_YAPE` | Número Yape (lo da Erika) |
| `NEXT_PUBLIC_CUENTA` | Cuenta para transferencias (la da Erika) |

4. Pulsa **Deploy**.

Las variables `NEXT_PUBLIC_*` se fijan al construir: si las cambias después, hay que volver a desplegar.

## 3. Prueba después de desplegar

1. Abre el sitio, arma una docena y envía un pedido de prueba. Debe salir un código `CM-XXXXXX`.
2. Entra a `/panel` con `PANEL_CLAVE`. El pedido debe aparecer y no debe verse el aviso de "modo de prueba".
3. Avanza el estado (Recibido → Preparando → Listo → Entregado).
4. En el panel, crea una marca y una gama, asígnalas a un producto y revisa que se vean en el catálogo.
5. Pon stock 1 a un producto, pide 2 y comprueba que lo rechaza con el mensaje de stock.
6. Borra el pedido de prueba desde Supabase (**Table Editor → pedidos**) antes de abrir al público.

## Qué falta para vender de verdad

- **Precios, productos y fotos reales:** hoy el catálogo muestra `[S/ precio]` y fotos de muestra. Falta lo que entregue Erika.
- **Tarjeta (Culqi):** aún no está integrada; en pantalla dice "Muy pronto". Yape y transferencia funcionan como pago manual.
- **Panel con clave compartida:** sirve para empezar. Más adelante conviene pasar a Supabase Auth con usuario y contraseña propios.
- **Dominio propio:** se agrega en Vercel → Settings → Domains.
- **Fotos en Supabase Storage:** si las subes a un bucket público, el sitio ya acepta imágenes de ese servidor (`next.config.ts`).
