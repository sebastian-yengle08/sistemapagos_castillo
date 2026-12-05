import { esLista } from "@/domain/inventario";
import { repoCatalogo } from "@/lib/catalogo-repo";
import { panelAutorizado } from "@/lib/panel-auth";

type Ctx = { params: Promise<{ tipo: string; id: string }> };

function idValido(id: string): number | null {
  return /^\d{1,15}$/.test(id) && Number(id) > 0 ? Number(id) : null;
}

/** Cambia el nombre de una marca o gama. */
export async function PATCH(request: Request, { params }: Ctx) {
  if (!panelAutorizado(request)) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { tipo, id } = await params;
  const n = idValido(id);
  if (!esLista(tipo) || n === null) return Response.json({ error: "No existe." }, { status: 404 });
  const cuerpo = await request.json().catch(() => null);
  try {
    const r = await repoCatalogo().renombrar(tipo, n, cuerpo?.nombre);
    return r.ok ? Response.json({ item: r.valor }) : Response.json({ error: r.error }, { status: 422 });
  } catch (e) {
    console.error("No se pudo renombrar", e);
    return Response.json({ error: "No pudimos guardar. Inténtalo otra vez." }, { status: 500 });
  }
}

/** Quita una marca o gama; los productos que la usaban quedan sin asignar. */
export async function DELETE(request: Request, { params }: Ctx) {
  if (!panelAutorizado(request)) return Response.json({ error: "No autorizado." }, { status: 401 });
  const { tipo, id } = await params;
  const n = idValido(id);
  if (!esLista(tipo) || n === null) return Response.json({ error: "No existe." }, { status: 404 });
  try {
    const quitado = await repoCatalogo().eliminar(tipo, n);
    return quitado ? Response.json({ ok: true }) : Response.json({ error: "Ya no existe." }, { status: 404 });
  } catch (e) {
    console.error("No se pudo quitar", e);
    return Response.json({ error: "No pudimos quitarlo. Inténtalo otra vez." }, { status: 500 });
  }
}
