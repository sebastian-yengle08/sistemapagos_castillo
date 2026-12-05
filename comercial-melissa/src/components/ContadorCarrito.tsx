"use client";

import Link from "next/link";
import { useCarrito } from "@/lib/carrito";
import { IconoBolsa } from "./Iconos";

export function ContadorCarrito() {
  const lineas = useCarrito();
  const n = lineas.length;
  const texto = n === 0 ? "Ver mi pedido, vacío" : `Ver mi pedido, ${n} ${n === 1 ? "producto" : "productos"}`;
  return (
    <Link
      href="/pedido"
      aria-label={texto}
      className="btn relative !min-h-[46px] !w-[46px] !gap-0 !p-0 border border-tinta/20 text-tinta"
    >
      <IconoBolsa />
      {n > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-vino px-1 text-xs font-bold text-white"
        >
          {n}
        </span>
      ) : null}
    </Link>
  );
}
