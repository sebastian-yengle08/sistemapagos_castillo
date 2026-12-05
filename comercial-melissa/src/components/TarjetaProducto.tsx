"use client";

import Link from "next/link";
import { ETIQUETA_UNIDAD, nombreProducto, type Producto } from "@/data/muestras";
import { formatearSoles } from "@/domain/precios";
import { useDisponibilidad } from "@/lib/disponibilidad";
import { BotonAgregar } from "./BotonAgregar";
import { ImagenProducto } from "./ImagenProducto";

export function TarjetaProducto({ producto, indice }: { producto: Producto; indice: number }) {
  const { marca, gama, agotado } = useDisponibilidad(producto.slug);
  const nombre = nombreProducto(producto);
  const precio = formatearSoles(producto.precioCentimos);
  const porDocena = producto.unidadVenta === "docena";

  return (
    <article
      className="tarjeta tarjeta-enlace entra flex flex-col overflow-hidden"
      style={{ "--i": Math.min(indice, 8) } as React.CSSProperties}
    >
      {/* la foto va a ras de la tarjeta: sin marco propio */}
      <div className="relative">
        <ImagenProducto
          src={producto.fotoUrl}
          alt={nombre}
          categoria={producto.categoria}
          decorativa
          sizes="(min-width: 1024px) 280px, (min-width: 768px) 33vw, 50vw"
          className="h-[104px] md:h-[150px]"
        />
        <span className="absolute left-2 top-2 rounded-[10px] bg-vino px-2 py-[3px] text-[12px] font-bold text-white">
          {ETIQUETA_UNIDAD[producto.unidadVenta]}
        </span>
        {agotado && (
          <span className="absolute right-2 top-2 rounded-[10px] bg-tinta px-2 py-[3px] text-[12px] font-bold text-fondo">
            Agotado
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
        {(marca || gama) && (
          <p className="etiqueta !text-[12px] text-vino">{[marca, gama].filter(Boolean).join(" · ")}</p>
        )}
        <h2 className="line-clamp-2 break-words font-display text-[21px] leading-[1.05]">{nombre}</h2>
        <p className="line-clamp-2 text-[13px] leading-snug text-suave">{producto.detalle}</p>
        <p className="text-base font-bold">
          {precio}
          {porDocena ? <span className="block text-[13px] font-semibold text-suave">por docena</span> : null}
        </p>
        {agotado ? (
          <p className="btn btn-suave mt-auto !px-3 !font-bold text-suave">
            Agotado por ahora
          </p>
        ) : porDocena ? (
          <Link href={`/producto/${producto.slug}`} className="btn btn-vino mt-auto !px-3">
            Armar docena
          </Link>
        ) : (
          <BotonAgregar slug={producto.slug} nombre={nombre} />
        )}
      </div>
    </article>
  );
}
