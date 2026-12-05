import "server-only";
import { createClient } from "@supabase/supabase-js";
import { siguienteEstado, type Estado } from "@/domain/estados";
import { generarCodigoPedido, type LineaPedido, type PedidoValido } from "@/domain/pedido";

/**
 * Dónde viven los pedidos. Con SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY usa la base
 * de datos; sin ellas usa la memoria del servidor (solo para desarrollo: se pierde al
 * reiniciar). La clave de servicio NUNCA lleva NEXT_PUBLIC_ ni llega al navegador.
 */
export type PedidoGuardado = PedidoValido & { codigo: string; estado: Estado; creado: string };

export type CambioEstado =
  | { ok: true; pedido: PedidoGuardado }
  | { ok: false; motivo: "no-existe" | "paso-invalido" };

export interface RepoPedidos {
  readonly modo: "supabase" | "memoria";
  crear(p: PedidoValido): Promise<PedidoGuardado>;
  listar(): Promise<PedidoGuardado[]>;
  avanzar(codigo: string, haciaEstado: Estado): Promise<CambioEstado>;
}

/* ---------- memoria ---------- */

export function repoMemoria(almacen = new Map<string, PedidoGuardado>()): RepoPedidos {
  return {
    modo: "memoria",
    async crear(p) {
      let codigo = generarCodigoPedido();
      while (almacen.has(codigo)) codigo = generarCodigoPedido();
      const g: PedidoGuardado = { ...p, codigo, estado: "recibido", creado: new Date().toISOString() };
      almacen.set(codigo, g);
      return g;
    },
    async listar() {
      return [...almacen.values()].sort((a, b) => b.creado.localeCompare(a.creado));
    },
    async avanzar(codigo, haciaEstado) {
      const actual = almacen.get(codigo);
      if (!actual) return { ok: false, motivo: "no-existe" };
      if (siguienteEstado(actual.estado) !== haciaEstado) return { ok: false, motivo: "paso-invalido" };
      const nuevo = { ...actual, estado: haciaEstado };
      almacen.set(codigo, nuevo);
      return { ok: true, pedido: nuevo };
    },
  };
}

/* ---------- supabase ---------- */

type Fila = {
  codigo: string;
  nombre: string;
  telefono: string;
  entrega: PedidoValido["entrega"];
  direccion: string | null;
  pago: PedidoValido["pago"];
  estado: Estado;
  total_centimos: number | null;
  lineas: LineaPedido[];
  creado: string;
};

const deFila = (f: Fila): PedidoGuardado => ({
  codigo: f.codigo,
  nombre: f.nombre,
  telefono: f.telefono,
  entrega: f.entrega,
  direccion: f.direccion,
  pago: f.pago,
  estado: f.estado,
  totalCentimos: f.total_centimos,
  lineas: f.lineas,
  creado: f.creado,
});

function repoSupabase(url: string, clave: string): RepoPedidos {
  const db = createClient(url, clave, { auth: { persistSession: false } });
  return {
    modo: "supabase",
    async crear(p) {
      // el código es corto: si choca con otro (muy raro) se reintenta
      for (let intento = 0; intento < 5; intento++) {
        const codigo = generarCodigoPedido();
        const { data, error } = await db
          .from("pedidos")
          .insert({
            codigo,
            nombre: p.nombre,
            telefono: p.telefono,
            entrega: p.entrega,
            direccion: p.direccion,
            pago: p.pago,
            total_centimos: p.totalCentimos,
            lineas: p.lineas,
          })
          .select()
          .single();
        if (!error) {
          await db.from("pedido_estados_log").insert({ codigo, estado: "recibido" });
          return deFila(data as Fila);
        }
        if (error.code !== "23505") throw new Error(error.message);
      }
      throw new Error("No se pudo generar un código de pedido libre.");
    },
    async listar() {
      const { data, error } = await db
        .from("pedidos")
        .select()
        .order("creado", { ascending: false })
        .limit(200);
      if (error) throw new Error(error.message);
      return (data as Fila[]).map(deFila);
    },
    async avanzar(codigo, haciaEstado) {
      const { data: actual, error } = await db.from("pedidos").select("estado").eq("codigo", codigo).maybeSingle();
      if (error) throw new Error(error.message);
      if (!actual) return { ok: false, motivo: "no-existe" };
      if (siguienteEstado(actual.estado as Estado) !== haciaEstado) return { ok: false, motivo: "paso-invalido" };
      // condición sobre el estado anterior: si dos personas pulsan a la vez, solo una gana
      const { data, error: e2 } = await db
        .from("pedidos")
        .update({ estado: haciaEstado })
        .eq("codigo", codigo)
        .eq("estado", actual.estado)
        .select()
        .maybeSingle();
      if (e2) throw new Error(e2.message);
      if (!data) return { ok: false, motivo: "paso-invalido" };
      await db.from("pedido_estados_log").insert({ codigo, estado: haciaEstado });
      return { ok: true, pedido: deFila(data as Fila) };
    },
  };
}

/* ---------- selección ---------- */

const g = globalThis as unknown as { __repoPedidos?: RepoPedidos };

export function repoPedidos(): RepoPedidos {
  if (g.__repoPedidos) return g.__repoPedidos;
  const url = process.env.SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  g.__repoPedidos = url && clave ? repoSupabase(url, clave) : repoMemoria();
  return g.__repoPedidos;
}
