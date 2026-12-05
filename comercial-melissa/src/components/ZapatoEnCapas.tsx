"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";

// three.js pesa bastante: se descarga aparte y solo en el navegador, después de pintar la página
const Escena3D = dynamic(() => import("./ZapatoEnCapas3D"), { ssr: false, loading: () => null });

type Capa = {
  id: string;
  nombre: string;
  vende: string;
  descripcion: string;
  cta: string;
  href: string;
  cx: number;
  y: number;
  hw: number;
  hh: number;
  t: number;
  relleno: string;
};

const CAPAS: readonly Capa[] = [
  {
    id: "falsa",
    nombre: "Falsa",
    vende: "Tallas 5 a 9 · docena",
    descripcion:
      "La base interior del zapato. Se vende por docena (12 pares) en tallas 5 a 9. La serie normal lleva 2 pares de talla 5, 2 de talla 6, 4 de talla 7, 2 de talla 8 y 2 de talla 9.",
    cta: "Ver falsas",
    href: "/catalogo?cat=falsas",
    cx: 200, y: 92, hw: 96, hh: 38, t: 10, relleno: "#EADFCB",
  },
  {
    id: "microporoso",
    nombre: "Microporoso",
    vende: "Plancha · espesores",
    descripcion: "Plancha liviana para suelas y rellenos. Varios espesores y colores, por plancha.",
    cta: "Ver microporoso",
    href: "/catalogo?cat=microporoso",
    cx: 200, y: 170, hw: 96, hh: 38, t: 16, relleno: "#6E1F2F",
  },
  {
    id: "carton",
    nombre: "Cartón",
    vende: "Plancha · espesores",
    descripcion: "Cartón para contrafuertes y rellenos. Se vende por plancha.",
    cta: "Ver cartones",
    href: "/catalogo?cat=cartones",
    cx: 200, y: 244, hw: 96, hh: 38, t: 8, relleno: "#C9A878",
  },
  {
    id: "taco",
    nombre: "Taco",
    vende: "Docena por base",
    descripcion:
      "Taco por modelo y medida. Hay base 4, base 6 y base 8. La serie normal lleva 2 pares de base 4, 6 de base 6 y 4 de base 8, con tapilla camel o negra.",
    cta: "Ver tacos",
    href: "/catalogo?cat=tacos",
    cx: 120, y: 318, hw: 40, hh: 16, t: 52, relleno: "#3A332B",
  },
  {
    id: "pegamento",
    nombre: "Calzapeg",
    vende: "Pegamento · unidad",
    descripcion: "Pegamento para armar el calzado. Por unidad o por galón.",
    cta: "Ver pegamentos",
    href: "/catalogo?cat=pegamentos",
    cx: 320, y: 318, hw: 32, hh: 14, t: 56, relleno: "#EADFCB",
  },
];

function sombra(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.round(v * k);
  return `rgb(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)})`;
}

export function ZapatoEnCapas() {
  const [actual, setActual] = useState("taco");
  const [fallo3d, setFallo3d] = useState(false);
  const [listo3d, setListo3d] = useState(false);
  const sel = CAPAS.find((c) => c.id === actual) ?? CAPAS[0];
  const en3d = listo3d && !fallo3d;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4 rounded-[28px] bg-ilustracion p-4 md:p-5">
        <div className="relative aspect-[440/400] min-w-[230px] max-w-[360px] flex-[1_1_250px]">
          {!fallo3d && (
            <div
              className={`absolute inset-0 transition-opacity duration-300 ${en3d ? "opacity-100" : "opacity-0"}`}
            >
              <Escena3D
                capas={CAPAS}
                actual={actual}
                alFallar={() => setFallo3d(true)}
                alListo={() => setListo3d(true)}
              />
            </div>
          )}
        <svg
          viewBox="0 0 440 400"
          aria-hidden="true"
          className={`w-full transition-opacity duration-300 ${en3d ? "opacity-0" : "opacity-100"}`}
        >
          {CAPAS.map((c) => {
            const { cx, y, hw, hh, t } = c;
            const activa = c.id === actual;
            return (
              <g
                key={c.id}
                style={{
                  opacity: activa ? 1 : 0.4,
                  transform: activa ? "translateY(-6px)" : "none",
                  transition: "opacity 200ms ease, transform 260ms var(--ease-out)",
                }}
              >
                <path
                  d={`M${cx - hw} ${y}L${cx - hw} ${y + t}L${cx} ${y + hh + t}L${cx} ${y + hh}Z`}
                  fill={sombra(c.relleno, 0.55)}
                />
                <path
                  d={`M${cx + hw} ${y}L${cx + hw} ${y + t}L${cx} ${y + hh + t}L${cx} ${y + hh}Z`}
                  fill={sombra(c.relleno, 0.72)}
                />
                <path
                  d={`M${cx} ${y - hh}L${cx + hw} ${y}L${cx} ${y + hh}L${cx - hw} ${y}Z`}
                  fill={c.relleno}
                  stroke="rgba(0,0,0,.25)"
                />
              </g>
            );
          })}
        </svg>
        </div>

        <div role="radiogroup" aria-label="Capas del zapato" className="flex min-w-[200px] flex-[1_1_200px] flex-col gap-2">
          {CAPAS.map((c) => {
            const on = c.id === actual;
            return (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setActual(c.id)}
                className={`flex min-h-14 items-center gap-3 rounded-[18px] px-3.5 py-2 text-left transition-[background-color,transform] duration-150 active:scale-[0.98] ${
                  on ? "bg-vino text-white" : "hover:bg-tinta/[0.06]"
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 flex-none rounded border-[1.5px] border-black/35"
                  style={{ background: c.relleno }}
                />
                <span>
                  <span className="block font-display text-xl leading-none">{c.nombre}</span>
                  <span className={`mt-0.5 block text-[12.5px] ${on ? "text-white/85" : "text-suave"}`}>
                    {c.vende}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-[22px] border border-linea bg-tarjeta p-4 md:px-5">
        <div aria-live="polite" aria-atomic="true" className="min-w-0 flex-1 basis-72">
          <p className="font-display text-[26px] leading-none">{sel.nombre}</p>
          <p className="mt-1.5 text-sm leading-relaxed text-suave">{sel.descripcion}</p>
        </div>
        <Link href={sel.href} className="btn btn-vino">
          {sel.cta}
        </Link>
      </div>
    </div>
  );
}
