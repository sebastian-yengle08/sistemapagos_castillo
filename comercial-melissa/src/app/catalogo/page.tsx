import type { Metadata } from "next";
import { Cabecera } from "@/components/Cabecera";
import { CatalogoCliente } from "@/components/CatalogoCliente";
import { NavInferior } from "@/components/NavInferior";
import { Pie } from "@/components/Pie";
import { PRODUCTOS, type Categoria } from "@/data/muestras";

export const metadata: Metadata = { title: "Catálogo · Comercial Melissa" };

const VALIDAS: readonly string[] = ["tacos", "falsas", "microporoso", "cartones", "pegamentos"];

export default async function PaginaCatalogo({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string }>;
}) {
  const { cat } = await searchParams;
  const inicial = cat && VALIDAS.includes(cat) ? (cat as Categoria) : "todos";

  return (
    <>
      <Cabecera />
      <main id="contenido" className="pb-10">
        <div className="rounded-b-[28px] border-b border-linea pb-6 md:rounded-none md:border-0 md:pb-2">
          <div className="mx-auto max-w-[1180px] px-5">
            <p className="etiqueta mt-5 text-vino">Comercial Melissa</p>
            <h1 className="mt-1.5 text-[38px] leading-[1.05] md:text-6xl">Catálogo</h1>
            <p className="mt-1.5 text-[15px] text-suave">
              Todo lo que lleva tu zapato, por docena, plancha o unidad.
            </p>
          </div>
        </div>
        <div className="pt-4">
          <CatalogoCliente key={inicial} productos={PRODUCTOS} inicial={inicial} />
        </div>
      </main>
      <Pie />
      <NavInferior />
    </>
  );
}
