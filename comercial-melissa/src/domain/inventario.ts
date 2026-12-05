/** Reglas de marcas, gamas y stock. Puras: las usan el servidor y las pruebas. */

export type Lista = "marcas" | "gamas";
export const LISTAS: readonly Lista[] = ["marcas", "gamas"];

export type Item = { id: number; nombre: string };

export type Ajuste = {
  marcaId: number | null;
  gamaId: number | null;
  /** null = no se controla el stock (es opcional) */
  stock: number | null;
};

export const AJUSTE_VACIO: Ajuste = { marcaId: null, gamaId: null, stock: null };

export const STOCK_MAXIMO = 100_000;

export type Resultado<T> = { ok: true; valor: T } | { ok: false; error: string };

export function esLista(x: unknown): x is Lista {
  return x === "marcas" || x === "gamas";
}

/** Nombre de marca o gama: 2 a 40 caracteres, espacios limpios. */
export function validarNombre(x: unknown): Resultado<string> {
  const n = typeof x === "string" ? x.replace(/\s+/g, " ").trim() : "";
  if (n.length < 2 || n.length > 40) {
    return { ok: false, error: "El nombre debe tener entre 2 y 40 letras." };
  }
  return { ok: true, valor: n };
}

/** Compara nombres sin importar mayúsculas ni tildes: "Gucci" y "gucci" son la misma marca. */
export function claveNombre(n: string): string {
  return n
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function hayRepetido(items: readonly Item[], nombre: string, ignorarId?: number): boolean {
  const k = claveNombre(nombre);
  return items.some((i) => i.id !== ignorarId && claveNombre(i.nombre) === k);
}

/** Stock: vacío o null = no se controla; si no, un entero de 0 a STOCK_MAXIMO. */
export function validarStock(x: unknown): Resultado<number | null> {
  if (x === null || x === undefined || x === "") return { ok: true, valor: null };
  const n = typeof x === "string" && /^\d+$/.test(x.trim()) ? Number(x) : x;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 0 || n > STOCK_MAXIMO) {
    return { ok: false, error: `El stock debe ser un número entero de 0 a ${STOCK_MAXIMO.toLocaleString("en-US")}.` };
  }
  return { ok: true, valor: n };
}

/** Un id de marca o gama: entero positivo, o null para "sin asignar". */
export function validarIdOpcional(x: unknown): Resultado<number | null> {
  if (x === null || x === undefined || x === "") return { ok: true, valor: null };
  const n = typeof x === "string" && /^\d+$/.test(x) ? Number(x) : x;
  if (typeof n !== "number" || !Number.isSafeInteger(n) || n < 1) {
    return { ok: false, error: "Elección no válida." };
  }
  return { ok: true, valor: n };
}

export type CantidadPedida = { slug: string; cantidad: number };

/** Junta las líneas del pedido por producto: dos docenas del mismo modelo descuentan 2. */
export function totalesPorProducto(lineas: readonly CantidadPedida[]): CantidadPedida[] {
  const m = new Map<string, number>();
  for (const l of lineas) m.set(l.slug, (m.get(l.slug) ?? 0) + l.cantidad);
  return [...m].map(([slug, cantidad]) => ({ slug, cantidad }));
}
