import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArmadorDocena } from "@/components/ArmadorDocena";
import { PRODUCTOS, nombreProducto, obtenerProducto } from "@/data/muestras";

export function generateStaticParams() {
  return PRODUCTOS.filter((p) => p.unidadVenta === "docena").map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const p = obtenerProducto(slug);
  return { title: p ? `Armar docena de ${nombreProducto(p)} · Comercial Melissa` : "Producto" };
}

export default async function PaginaProducto({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const producto = obtenerProducto(slug);
  if (!producto || producto.unidadVenta !== "docena" || !producto.eje) notFound();
  return (
    <main id="contenido">
      <ArmadorDocena producto={producto} />
    </main>
  );
}
