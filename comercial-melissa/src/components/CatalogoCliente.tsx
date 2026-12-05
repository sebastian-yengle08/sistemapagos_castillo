"use client";

import { useEffect, useMemo, useState } from "react";
import { nombreProducto, type Categoria, type Producto } from "@/data/muestras";
import { urlWhatsApp } from "@/lib/config";
import { IconoBuscar } from "./Iconos";
import { TarjetaProducto } from "./TarjetaProducto";

type Filtro = "todos" | Categoria;

const CATEGORIAS: Array<{ id: Filtro; etiqueta: string }> = [
  { id: "todos", etiqueta: "Todos" },
  { id: "tacos", etiqueta: "Tacos" },
  { id: "falsas", etiqueta: "Falsas" },
  { id: "microporoso", etiqueta: "Microporoso" },
  { id: "cartones", etiqueta: "Cartones" },
  { id: "pegamentos", etiqueta: "Pegamentos" },
];

const sinTildes = (s: string) =>
  s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function CatalogoCliente({
  productos,
  inicial = "todos",
}: {
  productos: readonly Producto[];
  inicial?: Filtro;
}) {
  const [categoria, setCategoria] = useState<Filtro>(inicial);
  const [consulta, setConsulta] = useState("");

  const visibles = useMemo(() => {
    const q = sinTildes(consulta.trim());
    return productos.filter((p) => {
      if (categoria !== "todos" && p.categoria !== categoria) return false;
      if (!q) return true;
      return sinTildes(`${nombreProducto(p)} ${p.detalle}`).includes(q);
    });
  }, [productos, categoria, consulta]);

  // El lector de pantalla anuncia el conteo cuando la persona deja de escribir, no en cada letra.
  const [anunciados, setAnunciados] = useState(visibles.length);
  useEffect(() => {
    const t = setTimeout(() => setAnunciados(visibles.length), 600);
    return () => clearTimeout(t);
  }, [visibles.length]);

  const wa = urlWhatsApp("Hola, busco un producto que no encuentro en el catálogo.");

  return (
    <div>
      <div className="mx-auto max-w-[1180px] px-5">
        <label htmlFor="buscar" className="sr-only">
          Buscar modelo o producto
        </label>
        <div
          role="search"
          className="flex h-[50px] items-center gap-2.5 rounded-full border border-tinta/50 bg-tarjeta px-4 focus-within:border-vino focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-vino md:max-w-md"
        >
          <IconoBuscar className="shrink-0 text-suave" />
          <input
            id="buscar"
            type="search"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
            placeholder="Buscar modelo o producto"
            autoComplete="off"
            className="min-w-0 flex-1 bg-transparent text-tinta outline-none placeholder:text-suave"
          />
        </div>
      </div>

      <div
        role="group"
        aria-label="Categorías"
        className="sin-barra mx-auto flex max-w-[1180px] gap-2 overflow-x-auto px-5 pb-3.5 pt-4"
      >
        {CATEGORIAS.map((c) => (
          <button
            key={c.id}
            type="button"
            className="chip"
            aria-pressed={categoria === c.id}
            onClick={() => setCategoria(c.id)}
          >
            {c.etiqueta}
          </button>
        ))}
      </div>

      <p role="status" className="sr-only">
        {anunciados} {anunciados === 1 ? "producto" : "productos"}
      </p>

      {visibles.length > 0 ? (
        <div className="mx-auto grid max-w-[1180px] grid-cols-2 gap-3 px-5 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
          {visibles.map((p, i) => (
            <TarjetaProducto key={p.slug} producto={p} indice={i} />
          ))}
        </div>
      ) : (
        <div className="mx-auto max-w-[1180px] px-5">
          <div className="rounded-[22px] border border-dashed border-linea p-6 text-center text-sm text-suave">
            <p>No hay productos con eso todavía. Prueba con otra categoría.</p>
            {wa ? (
              <a href={wa} className="btn btn-borde mt-4">
                Pregúntanos por WhatsApp
              </a>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
