import "server-only";
import { createClient } from "@supabase/supabase-js";
import {
  AJUSTE_VACIO,
  hayRepetido,
  validarNombre,
  type Ajuste,
  type CantidadPedida,
  type Item,
  type Lista,
  type Resultado,
} from "@/domain/inventario";

/**
 * Marcas, gamas y stock. Igual que los pedidos: con SUPABASE_URL y
 * SUPABASE_SERVICE_ROLE_KEY usa la base; si no, la memoria del servidor (solo desarrollo).
 */
export type ResultadoDescuento =
  | { ok: true }
  | { ok: false; slug: string; disponible: number };

export interface RepoCatalogo {
  readonly modo: "supabase" | "memoria";
  listar(lista: Lista): Promise<Item[]>;
  crear(lista: Lista, nombre: string): Promise<Resultado<Item>>;
  renombrar(lista: Lista, id: number, nombre: string): Promise<Resultado<Item>>;
  eliminar(lista: Lista, id: number): Promise<boolean>;
  ajustes(): Promise<Record<string, Ajuste>>;
  guardarAjuste(slug: string, a: Ajuste): Promise<Resultado<Ajuste>>;
  /** Descuenta todo o nada: si algún producto no alcanza, no se descuenta ninguno. */
  descontar(items: readonly CantidadPedida[]): Promise<ResultadoDescuento>;
  devolver(items: readonly CantidadPedida[]): Promise<void>;
}

const REPETIDO = "Ya existe uno con ese nombre.";
const NO_EXISTE = "Ya no existe. Actualiza la lista.";

/* ---------- memoria ---------- */

type Estado = {
  marcas: Item[];
  gamas: Item[];
  ajustes: Map<string, Ajuste>;
  sig: number;
};

export function repoCatalogoMemoria(e: Estado = { marcas: [], gamas: [], ajustes: new Map(), sig: 1 }): RepoCatalogo {
  const ajusteDe = (slug: string): Ajuste => e.ajustes.get(slug) ?? AJUSTE_VACIO;
  return {
    modo: "memoria",
    async listar(lista) {
      return [...e[lista]].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
    },
    async crear(lista, nombre) {
      const n = validarNombre(nombre);
      if (!n.ok) return n;
      if (hayRepetido(e[lista], n.valor)) return { ok: false, error: REPETIDO };
      const item = { id: e.sig++, nombre: n.valor };
      e[lista].push(item);
      return { ok: true, valor: item };
    },
    async renombrar(lista, id, nombre) {
      const n = validarNombre(nombre);
      if (!n.ok) return n;
      const i = e[lista].findIndex((x) => x.id === id);
      if (i < 0) return { ok: false, error: NO_EXISTE };
      if (hayRepetido(e[lista], n.valor, id)) return { ok: false, error: REPETIDO };
      e[lista][i] = { id, nombre: n.valor };
      return { ok: true, valor: e[lista][i] };
    },
    async eliminar(lista, id) {
      const i = e[lista].findIndex((x) => x.id === id);
      if (i < 0) return false;
      e[lista].splice(i, 1);
      // los productos que la usaban quedan sin asignar
      for (const [slug, a] of e.ajustes) {
        const campo = lista === "marcas" ? "marcaId" : "gamaId";
        if (a[campo] === id) e.ajustes.set(slug, { ...a, [campo]: null });
      }
      return true;
    },
    async ajustes() {
      return Object.fromEntries(e.ajustes);
    },
    async guardarAjuste(slug, a) {
      if (a.marcaId !== null && !e.marcas.some((m) => m.id === a.marcaId)) return { ok: false, error: NO_EXISTE };
      if (a.gamaId !== null && !e.gamas.some((g) => g.id === a.gamaId)) return { ok: false, error: NO_EXISTE };
      e.ajustes.set(slug, a);
      return { ok: true, valor: a };
    },
    async descontar(items) {
      for (const it of items) {
        const s = ajusteDe(it.slug).stock;
        if (s !== null && s < it.cantidad) return { ok: false, slug: it.slug, disponible: s };
      }
      for (const it of items) {
        const a = ajusteDe(it.slug);
        if (a.stock !== null) e.ajustes.set(it.slug, { ...a, stock: a.stock - it.cantidad });
      }
      return { ok: true };
    },
    async devolver(items) {
      for (const it of items) {
        const a = ajusteDe(it.slug);
        if (a.stock !== null) e.ajustes.set(it.slug, { ...a, stock: a.stock + it.cantidad });
      }
    },
  };
}

/* ---------- supabase ---------- */

type FilaAjuste = { slug: string; marca_id: number | null; gama_id: number | null; stock: number | null };

function repoCatalogoSupabase(url: string, clave: string): RepoCatalogo {
  const db = createClient(url, clave, { auth: { persistSession: false } });
  const falla = (m: string) => new Error(m);

  return {
    modo: "supabase",
    async listar(lista) {
      const { data, error } = await db.from(lista).select("id, nombre").order("nombre");
      if (error) throw falla(error.message);
      return data as Item[];
    },
    async crear(lista, nombre) {
      const n = validarNombre(nombre);
      if (!n.ok) return n;
      const { data, error } = await db.from(lista).insert({ nombre: n.valor }).select("id, nombre").single();
      if (error) {
        if (error.code === "23505") return { ok: false, error: REPETIDO };
        throw falla(error.message);
      }
      return { ok: true, valor: data as Item };
    },
    async renombrar(lista, id, nombre) {
      const n = validarNombre(nombre);
      if (!n.ok) return n;
      const { data, error } = await db.from(lista).update({ nombre: n.valor }).eq("id", id).select("id, nombre").maybeSingle();
      if (error) {
        if (error.code === "23505") return { ok: false, error: REPETIDO };
        throw falla(error.message);
      }
      return data ? { ok: true, valor: data as Item } : { ok: false, error: NO_EXISTE };
    },
    async eliminar(lista, id) {
      const { data, error } = await db.from(lista).delete().eq("id", id).select("id");
      if (error) throw falla(error.message);
      return (data?.length ?? 0) > 0;
    },
    async ajustes() {
      const { data, error } = await db.from("producto_ajustes").select();
      if (error) throw falla(error.message);
      return Object.fromEntries(
        (data as FilaAjuste[]).map((f) => [f.slug, { marcaId: f.marca_id, gamaId: f.gama_id, stock: f.stock }]),
      );
    },
    async guardarAjuste(slug, a) {
      const { data: antes } = await db.from("producto_ajustes").select("stock").eq("slug", slug).maybeSingle();
      const { error } = await db
        .from("producto_ajustes")
        .upsert({ slug, marca_id: a.marcaId, gama_id: a.gamaId, stock: a.stock });
      if (error) {
        if (error.code === "23503") return { ok: false, error: NO_EXISTE };
        throw falla(error.message);
      }
      const delta = (a.stock ?? 0) - ((antes?.stock as number | null | undefined) ?? 0);
      if (a.stock !== null && delta !== 0) {
        await db.from("stock_movimientos").insert({ slug, delta, motivo: "ajuste" });
      }
      return { ok: true, valor: a };
    },
    async descontar(items) {
      const hechos: CantidadPedida[] = [];
      for (const it of items) {
        const { data, error } = await db.rpc("descontar_stock", { p_slug: it.slug, p_cantidad: it.cantidad });
        if (error) {
          await this.devolver(hechos);
          throw falla(error.message);
        }
        if (data !== true) {
          await this.devolver(hechos);
          const { data: f } = await db.from("producto_ajustes").select("stock").eq("slug", it.slug).maybeSingle();
          return { ok: false, slug: it.slug, disponible: (f?.stock as number | undefined) ?? 0 };
        }
        hechos.push(it);
      }
      return { ok: true };
    },
    async devolver(items) {
      for (const it of items) {
        const { data } = await db.from("producto_ajustes").select("stock").eq("slug", it.slug).maybeSingle();
        const actual = data?.stock as number | null | undefined;
        if (actual === null || actual === undefined) continue;
        await db.from("producto_ajustes").update({ stock: actual + it.cantidad }).eq("slug", it.slug);
        await db.from("stock_movimientos").insert({ slug: it.slug, delta: it.cantidad, motivo: "devolucion" });
      }
    },
  };
}

/* ---------- selección ---------- */

const g = globalThis as unknown as { __repoCatalogo?: RepoCatalogo };

export function repoCatalogo(): RepoCatalogo {
  if (g.__repoCatalogo) return g.__repoCatalogo;
  const url = process.env.SUPABASE_URL;
  const clave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  g.__repoCatalogo = url && clave ? repoCatalogoSupabase(url, clave) : repoCatalogoMemoria();
  return g.__repoCatalogo;
}
