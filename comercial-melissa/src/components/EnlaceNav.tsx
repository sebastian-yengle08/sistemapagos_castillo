"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Enlace de la barra superior. Marca la página actual para lectores de pantalla. */
export function EnlaceNav({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
  coincide?: string;
}) {
  const ruta = usePathname();
  const destino = href.split(/[?#]/)[0] || "/";
  const actual = !href.includes("?") && !href.includes("#") && ruta === destino;
  return (
    <Link
      href={href}
      aria-current={actual ? "page" : undefined}
      className={`flex min-h-11 items-center rounded-full px-3.5 transition-colors duration-150 ${
        actual ? "bg-vino text-white" : "hover:bg-tinta/[0.06]"
      }`}
    >
      {children}
    </Link>
  );
}
