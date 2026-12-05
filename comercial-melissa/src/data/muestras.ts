/**
 * Productos de EJEMPLO. Los reales (nombres, precios, fotos) los define Erika;
 * hasta entonces el precio es null y se muestra "[S/ precio]".
 * Cuando exista Supabase, esto se reemplaza por una consulta con la misma forma.
 */
import type { Eje } from "@/domain/frases";

export type Categoria = "tacos" | "falsas" | "microporoso" | "cartones" | "pegamentos";
export type UnidadVenta = "docena" | "plancha" | "unidad";

export type Producto = {
  slug: string;
  categoria: Categoria;
  /** "Gucci", "Plus"… vacío cuando el producto no tiene modelo */
  modelo: string;
  /** medida del taco: "Taco Gucci x5" = modelo Gucci con medida 5 */
  medida: string | null;
  unidadVenta: UnidadVenta;
  /** eje por el que se arma la docena; null si no se arma */
  eje: Eje | null;
  valoresEje: readonly number[];
  precioCentimos: number | null;
  fotoUrl: string | null;
  detalle: string;
};

const SINGULAR: Record<Categoria, string> = {
  tacos: "Taco",
  falsas: "Falsa",
  microporoso: "Microporoso",
  cartones: "Cartón",
  pegamentos: "",
};

/** El nombre se compone; nunca se guardan códigos como "146" o "780". */
export function nombreProducto(p: Pick<Producto, "categoria" | "modelo" | "medida">): string {
  const base = [SINGULAR[p.categoria], p.modelo].filter(Boolean).join(" ");
  return p.medida ? `${base} x${p.medida}` : base;
}

export const PRODUCTOS: readonly Producto[] = [
  {
    slug: "taco-gucci-x5",
    categoria: "tacos",
    modelo: "Gucci",
    medida: "5",
    unidadVenta: "docena",
    eje: "base",
    valoresEje: [4, 6, 8],
    precioCentimos: null,
    fotoUrl: null,
    detalle: "Medida 5",
  },
  {
    slug: "taco-plus-x7",
    categoria: "tacos",
    modelo: "Plus",
    medida: "7",
    unidadVenta: "docena",
    eje: "base",
    valoresEje: [4, 6, 8],
    precioCentimos: null,
    fotoUrl: null,
    detalle: "Medida 7",
  },
  {
    slug: "falsa-modelo-01",
    categoria: "falsas",
    modelo: "modelo 01",
    medida: null,
    unidadVenta: "docena",
    eje: "talla",
    valoresEje: [5, 6, 7, 8, 9],
    precioCentimos: null,
    fotoUrl: null,
    detalle: "Tallas 5 a 9",
  },
  {
    slug: "microporoso",
    categoria: "microporoso",
    modelo: "",
    medida: null,
    unidadVenta: "plancha",
    eje: null,
    valoresEje: [],
    precioCentimos: null,
    fotoUrl: null,
    detalle: "Varios espesores",
  },
  {
    slug: "carton",
    categoria: "cartones",
    modelo: "",
    medida: null,
    unidadVenta: "plancha",
    eje: null,
    valoresEje: [],
    precioCentimos: null,
    fotoUrl: null,
    detalle: "Varios espesores",
  },
  {
    slug: "calzapeg",
    categoria: "pegamentos",
    modelo: "Calzapeg",
    medida: null,
    unidadVenta: "unidad",
    eje: null,
    valoresEje: [],
    precioCentimos: null,
    fotoUrl: null,
    detalle: "Pegamento",
  },
];

export function obtenerProducto(slug: string): Producto | undefined {
  return PRODUCTOS.find((p) => p.slug === slug);
}

export const ETIQUETA_UNIDAD: Record<UnidadVenta, string> = {
  docena: "Docena",
  plancha: "Plancha",
  unidad: "Unidad",
};
