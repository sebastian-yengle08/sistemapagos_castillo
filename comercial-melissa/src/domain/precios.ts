/**
 * Precios en céntimos (enteros) para no arrastrar errores de coma flotante.
 * El cálculo REAL se hace en el servidor; esto solo se importa allí
 * y en la vista previa. `null` = precio todavía no definido.
 */
export type Centimos = number;

export function subtotalLinea(precioUnitario: Centimos | null, cantidad: number): Centimos | null {
  if (precioUnitario === null) return null;
  if (!Number.isSafeInteger(cantidad) || cantidad < 1) return null;
  return precioUnitario * cantidad;
}

export function totalPedido(subtotales: Array<Centimos | null>): Centimos | null {
  let suma = 0;
  for (const s of subtotales) {
    if (s === null) return null;
    suma += s;
  }
  return suma;
}

/** "S/ 1,500.00". Sin precio real todavía: "[S/ precio]". Independiente del idioma del equipo. */
export function formatearSoles(c: Centimos | null, marcador = "[S/ precio]"): string {
  if (c === null || !Number.isSafeInteger(c) || c < 0) return marcador;
  const enteros = Math.floor(c / 100);
  const resto = String(c % 100).padStart(2, "0");
  const miles = String(enteros).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `S/ ${miles}.${resto}`;
}
