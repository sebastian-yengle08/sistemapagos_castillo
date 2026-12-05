/**
 * Reglas de la docena. Lógica pura: sin React ni base de datos.
 * 1 docena = 12 PARES. Se arma por base (tacos) o por talla (falsas).
 */
export const PARES_POR_DOCENA = 12;

/** valor del eje (base 4, talla 7…) → cantidad de pares */
export type Composicion = Readonly<Record<number, number>>;

export const BASES_TACO = [4, 6, 8] as const;
export const TALLAS_FALSA = [5, 6, 7, 8, 9] as const;

export const SERIE_NORMAL_TACOS: Composicion = { 4: 2, 6: 6, 8: 4 };
export const SERIE_NORMAL_FALSAS: Composicion = { 5: 2, 6: 2, 7: 4, 8: 2, 9: 2 };

export type DocenaArmada = {
  id: string;
  etiqueta: string;
  composicion: Composicion;
};

export const DOCENAS_ARMADAS_TACOS: readonly DocenaArmada[] = [
  { id: "base-8", etiqueta: "12 pares de base 8", composicion: { 8: 12 } },
  { id: "base-6", etiqueta: "12 pares de base 6", composicion: { 6: 12 } },
  { id: "base-6-8", etiqueta: "6 de base 6 y 6 de base 8", composicion: { 6: 6, 8: 6 } },
];

/** Tapillas de los tacos. "Otra" es cualquier otro color; se aclara al pedir. */
export const TAPILLAS = [
  { id: "camel", etiqueta: "Camel", color: "#C98A3B" },
  { id: "negra", etiqueta: "Negra", color: "#1A1A1A" },
  { id: "otra", etiqueta: "Otra", color: "#FFFFFF" },
] as const;

export function etiquetaTapilla(id: string): string {
  return TAPILLAS.find((t) => t.id === id)?.etiqueta.toLowerCase() ?? id;
}

export function totalPares(c: Composicion): number {
  return Object.values(c).reduce((suma, n) => suma + n, 0);
}

export function faltan(c: Composicion): number {
  return Math.max(0, PARES_POR_DOCENA - totalPares(c));
}

export function esDocenaCompleta(c: Composicion): boolean {
  return totalPares(c) === PARES_POR_DOCENA;
}

/** Misma docena aunque los valores con 0 pares estén o no escritos. */
export function mismaComposicion(a: Composicion, b: Composicion): boolean {
  const claves = new Set([...Object.keys(a), ...Object.keys(b)].map(Number));
  return [...claves].every((v) => paresDe(a, v) === paresDe(b, v));
}

export function paresDe(c: Composicion, valor: number): number {
  return c[valor] ?? 0;
}

/** Suma un par. Si la docena ya está llena, no cambia nada (tope 12). */
export function agregarPar(c: Composicion, valor: number): Composicion {
  if (totalPares(c) >= PARES_POR_DOCENA) return c;
  return { ...c, [valor]: paresDe(c, valor) + 1 };
}

/** Quita un par. Nunca baja de 0. */
export function quitarPar(c: Composicion, valor: number): Composicion {
  const actual = paresDe(c, valor);
  if (actual <= 0) return c;
  return { ...c, [valor]: actual - 1 };
}

export type Validacion = { ok: true } | { ok: false; motivo: string };

/** Validación que también se repite en el servidor antes de crear el pedido. */
export function validarComposicion(
  entrada: unknown,
  valoresPermitidos: readonly number[],
): Validacion {
  if (typeof entrada !== "object" || entrada === null || Array.isArray(entrada)) {
    return { ok: false, motivo: "La composición de la docena no es válida." };
  }
  for (const [clave, n] of Object.entries(entrada)) {
    // "4" sí; "04" o "4.0" no: evita contar dos veces el mismo valor.
    if (!/^\d+$/.test(clave) || String(Number(clave)) !== clave) {
      return { ok: false, motivo: "La composición de la docena no es válida." };
    }
    const valor = Number(clave);
    if (!valoresPermitidos.includes(valor)) {
      return { ok: false, motivo: `El valor ${valor} no existe para este producto.` };
    }
    if (typeof n !== "number" || !Number.isInteger(n) || n < 0) {
      return { ok: false, motivo: "Los pares deben ser números enteros, de 0 en adelante." };
    }
  }
  const c = entrada as Composicion;
  const total = totalPares(c);
  if (total !== PARES_POR_DOCENA) {
    return {
      ok: false,
      motivo:
        total < PARES_POR_DOCENA
          ? `Faltan ${PARES_POR_DOCENA - total} pares para completar la docena.`
          : `Sobran ${total - PARES_POR_DOCENA} pares: la docena es de 12.`,
    };
  }
  return { ok: true };
}
