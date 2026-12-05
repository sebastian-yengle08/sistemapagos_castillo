import { esLista } from "@/domain/inventario";
import { repoCatalogo } from "@/lib/catalogo-repo";
import { panelAutorizado } from "@/lib/panel-auth";

type Ctx = { params: Promise<{ tipo: string }> };

/** Lista las marcas o las gamas. */
export async function GET(request: Request, { params }: Ctx) {
  if (!panelAutorizado(request)) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { tipo } = await params;
  if (!esLista(tipo)) return Response.json({ error: "No existe." }, { status: 404 });
  try {
    return Response.json({ items: await repoCatalogo().listar(tipo) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("No se pudo leer la lista", e);
    return Response.json({ error: "No pudimos leer la lista." }, { status: 500 });
  }
}

/** Agrega una marca o una gama. */
export async function POST(request: Request, { params }: Ctx) {
  if (!panelAutorizado(request)) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { tipo } = await params;
  if (!esLista(tipo)) return Response.json({ error: "No existe." }, { status: 404 });
  const cuerpo = await request.json().catch(() => null);
  try {
    const r = await repoCatalogo().crear(tipo, cuerpo?.nombre);
    return r.ok ? Response.json({ item: r.valor }, { status: 201 }) : Response.json({ error: r.error }, { status: 422 });
  } catch (e) {
    console.error("No se pudo crear", e);
    return Response.json({ error: "No pudimos guardar. Inténtalo otra vez." }, { status: 500 });
  }
}
