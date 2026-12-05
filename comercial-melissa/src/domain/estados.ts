export const ESTADOS = ["recibido", "preparando", "listo", "entregado"] as const;
export type Estado = (typeof ESTADOS)[number];

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  recibido: "Recibido",
  preparando: "Preparando",
  listo: "Listo",
  entregado: "Entregado",
};

/** Un pedido solo avanza un paso a la vez. */
export function siguienteEstado(e: Estado): Estado | null {
  const i = ESTADOS.indexOf(e);
  return i >= 0 && i < ESTADOS.length - 1 ? ESTADOS[i + 1] : null;
}

export function textoAccionSiguiente(e: Estado): string | null {
  const s = siguienteEstado(e);
  return s ? `Pasar a: ${ETIQUETA_ESTADO[s]}` : null;
}
