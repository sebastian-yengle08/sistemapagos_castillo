import Image from "next/image";
import type { Categoria } from "@/data/muestras";
import { GlifoProducto } from "./GlifoProducto";
import { IconoFoto } from "./Iconos";

/**
 * Marcador reemplazable de la foto del producto.
 * Con `src` muestra la foto real (Supabase Storage); sin ella, un marcador discreto.
 * Sin marcos ni tiras: la foto ocupa todo el espacio.
 *  - `neutro`: icono de cámara (pantalla grande del armador) en vez del dibujo del producto.
 *  - `decorativa`: el nombre ya está escrito al lado, así que no se repite al lector de pantalla.
 */
export function ImagenProducto({
  src,
  alt,
  categoria,
  className = "",
  glifo = 86,
  etiqueta,
  prioridad = false,
  sizes = "(min-width: 768px) 520px, 100vw",
  neutro = false,
  decorativa = false,
}: {
  src: string | null;
  alt: string;
  categoria: Categoria;
  className?: string;
  glifo?: number;
  etiqueta?: string;
  prioridad?: boolean;
  /** tamaño real en pantalla: evita bajar fotos enormes para una miniatura */
  sizes?: string;
  neutro?: boolean;
  decorativa?: boolean;
}) {
  if (src) {
    return (
      <div className={`relative overflow-hidden bg-ilustracion ${className}`}>
        <Image
          src={src}
          alt={decorativa ? "" : alt}
          fill
          priority={prioridad}
          sizes={sizes}
          className="object-cover"
        />
      </div>
    );
  }
  return (
    <div
      {...(decorativa
        ? { "aria-hidden": true }
        : { role: "img", "aria-label": `Foto pendiente de ${alt}` })}
      className={`flex flex-col items-center justify-center gap-2 bg-ilustracion ${className}`}
    >
      {neutro ? (
        <IconoFoto size={glifo} className="text-suave/60" />
      ) : (
        <GlifoProducto categoria={categoria} ancho={glifo} />
      )}
      {etiqueta ? <span className="text-xs text-suave">{etiqueta}</span> : null}
    </div>
  );
}
