import { totalPares, type Composicion } from "./docena";

export type Eje = "base" | "talla";

function pares(n: number): string {
  return n === 1 ? "1 par" : `${n} pares`;
}

function unir(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? "";
  return `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}`;
}

function entradas(c: Composicion): Array<[number, number]> {
  return Object.entries(c)
    .map(([v, n]) => [Number(v), n] as [number, number])
    .filter(([, n]) => n > 0)
    .sort((a, b) => a[0] - b[0]);
}

/**
 * Redacta la docena como frase clara, siempre con unidad.
 *  - tacos:  "2 pares de base 4, 6 de base 6 y 4 de base 8"
 *  - falsas (conTotal): "12 pares: 2 de talla 5, 2 de talla 6, 4 de talla 7, 2 de talla 8 y 2 de talla 9"
 */
export function fraseComposicion(
  c: Composicion,
  eje: Eje,
  opciones: { conTotal?: boolean } = {},
): string {
  const lista = entradas(c);
  if (lista.length === 0) return "Todavía sin pares";

  if (lista.length === 1) {
    const [valor, n] = lista[0];
    return `${pares(n)} de ${eje} ${valor}`;
  }

  if (opciones.conTotal) {
    const partes = lista.map(([valor, n]) => `${n} de ${eje} ${valor}`);
    return `${pares(totalPares(c))}: ${unir(partes)}`;
  }

  const partes = lista.map(([valor, n], i) =>
    i === 0 ? `${pares(n)} de ${eje} ${valor}` : `${n} de ${eje} ${valor}`,
  );
  return unir(partes);
}
