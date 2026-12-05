"use client";

import { useEffect, useRef, useState } from "react";
import { agregarAlCarrito } from "@/lib/carrito";
import { IconoCheck } from "./Iconos";

/** Para productos que se venden por plancha o unidad (no se arman por docena). */
export function BotonAgregar({ slug, nombre }: { slug: string; nombre: string }) {
  const [agregado, setAgregado] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(temporizador.current), []);

  function agregar() {
    agregarAlCarrito({ slug, cantidad: 1 });
    setAgregado(true);
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setAgregado(false), 1600);
  }

  return (
    <>
      <button type="button" onClick={agregar} className="btn btn-vino mt-1">
        {agregado ? (
          <>
            <IconoCheck /> Agregado
          </>
        ) : (
          "Agregar"
        )}
        <span className="sr-only"> {nombre}</span>
      </button>
      <span role="status" className="sr-only">
        {agregado ? `${nombre} agregado a tu pedido` : ""}
      </span>
    </>
  );
}
