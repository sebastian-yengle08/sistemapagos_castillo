import { nombreProducto, obtenerProducto } from "@/data/muestras";
import { totalesPorProducto } from "@/domain/inventario";
import { validarPedido } from "@/domain/pedido";
import { repoCatalogo } from "@/lib/catalogo-repo";
import { repoPedidos } from "@/lib/pedidos-repo";

/**
 * Crea un pedido. El navegador solo dice QUÉ quiere; aquí se valida todo, se
 * calculan los precios y se descuenta el stock (si el producto lo controla).
 * Se guarda en Supabase si está configurado; si no, en la memoria del servidor.
 */
const MAX_BYTES = 20_000;

export async function POST(request: Request) {
  const texto = await request.text();
  if (texto.length > MAX_BYTES) {
    return Response.json({ error: "El pedido es demasiado grande." }, { status: 413 });
  }

  let cuerpo: unknown;
  try {
    cuerpo = JSON.parse(texto);
  } catch {
    return Response.json({ error: "No pudimos leer tu pedido." }, { status: 400 });
  }

  const r = validarPedido(cuerpo, obtenerProducto);
  if (!r.ok) return Response.json({ errores: r.errores }, { status: 422 });

  // En producción, sin base de datos los pedidos se perderían al reiniciar el servidor: no se aceptan.
  if (process.env.NODE_ENV === "production" && repoPedidos().modo === "memoria") {
    console.error("Pedido rechazado: falta configurar SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY");
    return Response.json(
      { error: "Los pedidos todavía no están activados. Escríbenos por WhatsApp." },
      { status: 503 },
    );
  }

  const pedidos = totalesPorProducto(r.pedido.lineas);
  const catalogo = repoCatalogo();

  try {
    const d = await catalogo.descontar(pedidos);
    if (!d.ok) {
      const p = obtenerProducto(d.slug);
      const nombre = p ? nombreProducto(p) : "un producto";
      const unidad = p?.unidadVenta === "docena" ? "docena" : p?.unidadVenta === "plancha" ? "plancha" : "unidad";
      const quedan =
        d.disponible === 0
          ? "Está agotado."
          : `Solo quedan ${d.disponible} ${d.disponible === 1 ? unidad : unidad === "docena" ? "docenas" : unidad === "plancha" ? "planchas" : "unidades"}.`;
      return Response.json(
        { errores: { lineas: `No alcanza el stock de ${nombre}. ${quedan} Ajusta tu pedido.` } },
        { status: 422 },
      );
    }

    try {
      const guardado = await repoPedidos().crear(r.pedido);
      return Response.json(
        {
          codigo: guardado.codigo,
          estado: guardado.estado,
          pago: guardado.pago,
          entrega: guardado.entrega,
          totalCentimos: guardado.totalCentimos,
        },
        { status: 201 },
      );
    } catch (e) {
      // el pedido no se guardó: el stock descontado vuelve a su lugar
      await catalogo.devolver(pedidos).catch((x) => console.error("No se pudo devolver el stock", x));
      throw e;
    }
  } catch (e) {
    console.error("No se pudo guardar el pedido", e);
    return Response.json(
      { error: "No pudimos guardar tu pedido. Inténtalo otra vez en un momento." },
      { status: 500 },
    );
  }
}
