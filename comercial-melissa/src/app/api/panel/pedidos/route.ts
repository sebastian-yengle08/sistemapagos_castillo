import { panelAutorizado } from "@/lib/panel-auth";
import { repoPedidos } from "@/lib/pedidos-repo";

/** Lista los pedidos para el panel. Solo con la cookie del panel. */
export async function GET(request: Request) {
  if (!panelAutorizado(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const repo = repoPedidos();
    return Response.json(
      { modo: repo.modo, pedidos: await repo.listar() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("No se pudieron leer los pedidos", e);
    return Response.json({ error: "No pudimos leer los pedidos." }, { status: 500 });
  }
}
