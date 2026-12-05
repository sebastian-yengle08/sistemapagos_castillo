import { PRODUCTOS } from "@/data/muestras";
import { repoCatalogo } from "@/lib/catalogo-repo";

/**
 * Lo único del inventario que ve el público: la marca, la gama y si está agotado.
 * Nunca se publican las cantidades de stock.
 */
export type Disponibilidad = { marca: string | null; gama: string | null; agotado: boolean };

export async function GET() {
  try {
    const repo = repoCatalogo();
    const [ajustes, marcas, gamas] = await Promise.all([repo.ajustes(), repo.listar("marcas"), repo.listar("gamas")]);
    const nombre = (lista: { id: number; nombre: string }[], id: number | null) =>
      lista.find((x) => x.id === id)?.nombre ?? null;

    const datos: Record<string, Disponibilidad> = {};
    for (const p of PRODUCTOS) {
      const a = ajustes[p.slug];
      datos[p.slug] = {
        marca: a ? nombre(marcas, a.marcaId) : null,
        gama: a ? nombre(gamas, a.gamaId) : null,
        agotado: a?.stock === 0,
      };
    }
    return Response.json(datos, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("No se pudo leer la disponibilidad", e);
    // sin datos el catálogo se ve igual: nada aparece como agotado
    return Response.json({}, { status: 200, headers: { "Cache-Control": "no-store" } });
  }
}
