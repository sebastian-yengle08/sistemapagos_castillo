import type { Categoria } from "@/data/muestras";

/**
 * Dibujo discreto que ocupa el lugar de la foto hasta que existan las reales.
 * Los colores de base siguen el sistema: base 4 beige, base 6 vino, base 8 tinta.
 */
export function GlifoProducto({ categoria, ancho = 86 }: { categoria: Categoria; ancho?: number }) {
  const alto = (ancho * 60) / 86;
  const props = { width: ancho, height: alto, viewBox: "0 0 86 60", "aria-hidden": true as const };

  if (categoria === "tacos") {
    return (
      <svg {...props}>
        <rect x="8" y="38" width="20" height="14" rx="3" className="fill-base4" />
        <rect x="33" y="14" width="20" height="38" rx="3" className="fill-vino" />
        <rect x="58" y="26" width="20" height="26" rx="3" className="fill-tinta" />
      </svg>
    );
  }
  if (categoria === "falsas") {
    return (
      <svg {...props}>
        {[4, 19, 49, 64].map((x) => (
          <rect key={x} x={x} y="34" width="12" height="18" rx="3" className="fill-base4" />
        ))}
        <rect x="34" y="14" width="12" height="38" rx="3" className="fill-vino" />
      </svg>
    );
  }
  if (categoria === "pegamentos") {
    return (
      <svg {...props}>
        <rect x="28" y="16" width="30" height="40" rx="6" className="fill-tinta" />
        <rect x="36" y="6" width="14" height="12" rx="3" className="fill-vino" />
        <rect x="28" y="30" width="30" height="10" className="fill-vino" />
      </svg>
    );
  }
  const color = categoria === "cartones" ? "fill-carton" : "fill-vino";
  const lado = categoria === "cartones" ? "fill-carton-lado" : "fill-vino-lado";
  return (
    <svg {...props}>
      <path d="M8 34l35-15 35 15-35 15z" className={color} />
      <path d="M8 34v8l35 15 35-15v-8l-35 15z" className={lado} />
    </svg>
  );
}
