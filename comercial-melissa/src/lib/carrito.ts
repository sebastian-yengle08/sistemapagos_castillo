import { useSyncExternalStore } from "react";
import { obtenerProducto } from "@/data/muestras";
import type { Composicion } from "@/domain/docena";

/**
 * Carrito del navegador. Guarda SOLO qué se pidió (producto, cantidad, composición).
 * Nunca guarda precios: el servidor los calcula al crear el pedido, y vuelve a
 * validar la composición. Lo que viene de localStorage se trata como no confiable.
 */
export type LineaCarrito = {
  id: string;
  slug: string;
  cantidad: number;
  composicion?: Composicion;
  tapilla?: string;
};

const CLAVE = "cm-carrito-v1";
const CANTIDAD_MAXIMA = 999;
const VACIO: readonly LineaCarrito[] = [];

let cache: readonly LineaCarrito[] | null = null;
const oyentes = new Set<() => void>();

function esComposicionValida(x: unknown): x is Composicion {
  if (typeof x !== "object" || x === null || Array.isArray(x)) return false;
  return Object.entries(x).every(
    ([k, n]) =>
      /^\d+$/.test(k) && String(Number(k)) === k && Number.isSafeInteger(n) && (n as number) >= 0,
  );
}

function esLineaValida(x: unknown): x is LineaCarrito {
  if (typeof x !== "object" || x === null) return false;
  const l = x as Record<string, unknown>;
  return (
    typeof l.id === "string" &&
    typeof l.slug === "string" &&
    Number.isSafeInteger(l.cantidad) &&
    (l.cantidad as number) >= 1 &&
    (l.cantidad as number) <= CANTIDAD_MAXIMA &&
    (l.composicion === undefined || esComposicionValida(l.composicion)) &&
    (l.tapilla === undefined || typeof l.tapilla === "string")
  );
}

/** Descarta basura y productos que ya no existen en el catálogo. */
function limpiar(crudo: unknown): readonly LineaCarrito[] {
  if (!Array.isArray(crudo)) return VACIO;
  const lineas = crudo.filter(esLineaValida).filter((l) => obtenerProducto(l.slug));
  return lineas.length === 0 ? VACIO : lineas;
}

function leer(): readonly LineaCarrito[] {
  if (cache) return cache;
  try {
    const crudo = window.localStorage.getItem(CLAVE);
    cache = crudo ? limpiar(JSON.parse(crudo)) : VACIO;
  } catch {
    cache = VACIO;
  }
  return cache;
}

function avisar() {
  oyentes.forEach((f) => f());
}

function guardar(lineas: readonly LineaCarrito[]) {
  cache = lineas;
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(lineas));
  } catch {
    /* modo privado: el carrito vive solo mientras la pestaña esté abierta */
  }
  avisar();
}

/** Un solo oyente de `storage` para todos los componentes suscritos. */
function alCambiarOtraPestana(e: StorageEvent) {
  if (e.key === null || e.key === CLAVE) {
    cache = null;
    avisar();
  }
}

function suscribir(f: () => void) {
  oyentes.add(f);
  if (oyentes.size === 1) window.addEventListener("storage", alCambiarOtraPestana);
  return () => {
    oyentes.delete(f);
    if (oyentes.size === 0) window.removeEventListener("storage", alCambiarOtraPestana);
  };
}

export function useCarrito(): readonly LineaCarrito[] {
  return useSyncExternalStore(suscribir, leer, () => VACIO);
}

export function agregarAlCarrito(linea: Omit<LineaCarrito, "id">) {
  const actuales = leer();
  // Planchas y unidades se acumulan en una sola línea; cada docena armada es su propia línea.
  if (!linea.composicion) {
    const existente = actuales.find((l) => l.slug === linea.slug && !l.composicion);
    if (existente) {
      guardar(
        actuales.map((l) =>
          l.id === existente.id
            ? { ...l, cantidad: Math.min(CANTIDAD_MAXIMA, l.cantidad + linea.cantidad) }
            : l,
        ),
      );
      return;
    }
  }
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  guardar([...actuales, { ...linea, id }]);
}

/** Sube o baja la cantidad de una línea de planchas o unidades (nunca por debajo de 1). */
export function cambiarCantidad(id: string, delta: number) {
  guardar(
    leer().map((l) =>
      l.id === id && !l.composicion
        ? { ...l, cantidad: Math.max(1, Math.min(CANTIDAD_MAXIMA, l.cantidad + delta)) }
        : l,
    ),
  );
}

export function quitarDelCarrito(id: string) {
  guardar(leer().filter((l) => l.id !== id));
}

export function vaciarCarrito() {
  guardar(VACIO);
}
