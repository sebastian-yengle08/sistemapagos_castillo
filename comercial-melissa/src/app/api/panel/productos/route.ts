import { nombreProducto, PRODUCTOS, ETIQUETA_UNIDAD } from "@/data/muestras";
import { AJUSTE_VACIO } from "@/domain/inventario";
import { repoCatalogo } from "@/lib/catalogo-repo";
import { panelAutorizado } from "@/lib/panel-auth";

/** Productos con su marca, gama y stock, más las listas para elegir. */
export async function GET(request: Request) {
  if (!panelAutorizado(request)) return Response.json({ error: "No autorizado." }, { status: 401 });
  try {
    const repo = repoCatalogo();
    const [ajustes, marcas, gamas] = await Promise.all([repo.ajustes(), repo.listar("marcas"), repo.listar("gamas")]);
    const productos = PRODUCTOS.map((p) => ({
      slug: p.slug,
      nombre: nombreProducto(p),
      unidad: ETIQUETA_UNIDAD[p.unidadVenta],
      ...(ajustes[p.slug] ?? AJUSTE_VACIO),
    }));
    return Response.json({ modo: repo.modo, productos, marcas, gamas }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("No se pudieron leer los productos", e);
    return Response.json({ error: "No pudimos leer los productos." }, { status: 500 });
  }
}
