import { obtenerProducto } from "@/data/muestras";
import { validarIdOpcional, validarStock } from "@/domain/inventario";
import { repoCatalogo } from "@/lib/catalogo-repo";
import { panelAutorizado } from "@/lib/panel-auth";

/** Guarda la marca, la gama y el stock de un producto. Stock vacío = no se controla. */
export async function PATCH(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!panelAutorizado(request)) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { slug } = await params;
  if (!obtenerProducto(slug)) return Response.json({ error: "No existe ese producto." }, { status: 404 });

  const c = await request.json().catch(() => null);
  const marca = validarIdOpcional(c?.marcaId);
  const gama = validarIdOpcional(c?.gamaId);
  const stock = validarStock(c?.stock);
  if (!marca.ok) return Response.json({ error: marca.error }, { status: 422 });
  if (!gama.ok) return Response.json({ error: gama.error }, { status: 422 });
  if (!stock.ok) return Response.json({ error: stock.error }, { status: 422 });

  try {
    const r = await repoCatalogo().guardarAjuste(slug, {
      marcaId: marca.valor,
      gamaId: gama.valor,
      stock: stock.valor,
    });
    return r.ok ? Response.json({ ajuste: r.valor }) : Response.json({ error: r.error }, { status: 422 });
  } catch (e) {
    console.error("No se pudo guardar el producto", e);
    return Response.json({ error: "No pudimos guardar. Inténtalo otra vez." }, { status: 500 });
  }
}
