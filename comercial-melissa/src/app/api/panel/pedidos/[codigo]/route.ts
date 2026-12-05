import { ESTADOS, type Estado } from "@/domain/estados";
import { panelAutorizado } from "@/lib/panel-auth";
import { repoPedidos } from "@/lib/pedidos-repo";

/** Pasa un pedido al siguiente estado. Solo un paso a la vez. */
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ codigo: string }> },
) {
  if (!panelAutorizado(request)) {
    return Response.json({ error: "No autorizado." }, { status: 401 });
  }
  const { codigo } = await params;
  const cuerpo = await request.json().catch(() => null);
  const estado = ESTADOS.find((e) => e === cuerpo?.estado) as Estado | undefined;
  if (!estado) return Response.json({ error: "Estado no válido." }, { status: 422 });

  try {
    const r = await repoPedidos().avanzar(codigo, estado);
    if (r.ok) return Response.json({ pedido: r.pedido });
    return r.motivo === "no-existe"
      ? Response.json({ error: "No encontramos ese pedido." }, { status: 404 })
      : Response.json(
          { error: "El pedido ya cambió de estado. Actualiza la lista." },
          { status: 409 },
        );
  } catch (e) {
    console.error("No se pudo cambiar el estado", e);
    return Response.json({ error: "No pudimos cambiar el estado." }, { status: 500 });
  }
}
