import Link from "next/link";
import { Cabecera } from "@/components/Cabecera";
import { NavInferior } from "@/components/NavInferior";
import { Pie } from "@/components/Pie";
import { ZapatoEnCapas } from "@/components/ZapatoEnCapas";

const PASOS = [
  { n: "1", titulo: "Elige", texto: "Modelo, medida y precio a la vista." },
  { n: "2", titulo: "Arma tu docena", texto: "Serie normal con un toque, o par por par." },
  { n: "3", titulo: "Paga y recoge", texto: "Yape o transferencia. Te avisamos cuando esté listo." },
] as const;

const ATAJOS = [
  { cat: "tacos", texto: "Tacos" },
  { cat: "falsas", texto: "Falsas" },
  { cat: "microporoso", texto: "Microporoso" },
  { cat: "cartones", texto: "Cartones" },
  { cat: "pegamentos", texto: "Pegamentos" },
] as const;

export default function Inicio() {
  return (
    <>
      <Cabecera />
      <main id="contenido">
        {/* Hero */}
        <section className="mx-auto max-w-[1180px] px-5 pb-14 pt-8 md:pt-12">
          <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr]">
            <div className="entra">
              <p className="etiqueta text-vino">Insumos para calzado · El Porvenir</p>
              <h1 className="mt-3 text-[clamp(44px,6vw,76px)] leading-[1.02]">
                Todo lo que lleva tu zapato.
                <br />
                <span className="text-vino">Por docena.</span>
              </h1>
              <p className="mt-4 max-w-[460px] text-[16.5px] leading-relaxed text-tinta/85">
                Falsas, microporoso, cartón, tacos y pegamento en un solo lugar. Arma tu serie,
                paga con Yape o transferencia y recoge en tienda.
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link href="/catalogo" className="btn btn-vino btn-lg">
                  Ver catálogo
                </Link>
                <Link href="/catalogo?cat=tacos" className="btn btn-borde btn-lg">
                  Elegir mi docena
                </Link>
              </div>
              {/* acceso directo a cada producto: en el celular se ve sin bajar */}
              <nav aria-label="Ir a un producto" className="mt-5 flex flex-wrap gap-2">
                {ATAJOS.map((a) => (
                  <Link key={a.cat} href={`/catalogo?cat=${a.cat}`} className="chip">
                    {a.texto}
                  </Link>
                ))}
              </nav>
            </div>
            <div className="entra" style={{ "--i": 2 } as React.CSSProperties}>
              <ZapatoEnCapas />
            </div>
          </div>
        </section>

        {/* Tu serie de siempre */}
        <section aria-labelledby="serie" className="mx-auto max-w-[1180px] px-5 pb-14">
          <p className="etiqueta text-suave">Tu serie de siempre</p>
          <h2 id="serie" className="mt-1.5 text-[clamp(36px,5vw,54px)] leading-none">
            Cada producto, medido como lo compras.
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            <article className="tarjeta entra overflow-hidden" style={{ "--i": 0 } as React.CSSProperties}>
              <div className="p-[18px] pb-1.5">
                <h3 className="text-[28px]">Tacos</h3>
                <p className="mt-1 text-[13.5px] text-suave">
                  Tu serie normal: 2 pares de base 4, 6 de base 6 y 4 de base 8
                </p>
              </div>
              <svg viewBox="0 0 300 130" aria-hidden="true" className="w-full">
                <rect x="40" y="76" width="44" height="30" rx="5" className="fill-base4" />
                <rect x="128" y="30" width="44" height="76" rx="5" className="fill-vino" />
                <rect x="216" y="50" width="44" height="56" rx="5" className="fill-tinta" />
                <g fontSize="13" fontWeight="700" textAnchor="middle" className="fill-tinta font-sans">
                  <text x="62" y="124">Base 4</text>
                  <text x="150" y="124">Base 6</text>
                  <text x="238" y="124">Base 8</text>
                  <text x="62" y="68">2 pares</text>
                  <text x="150" y="22">6 pares</text>
                  <text x="238" y="42">4 pares</text>
                </g>
              </svg>
              <div className="px-[18px] pb-[18px] pt-1.5">
                <Link href="/catalogo?cat=tacos" className="inline-flex min-h-11 items-center font-bold">
                  Ver tacos<span aria-hidden="true">&nbsp;→</span>
                </Link>
              </div>
            </article>

            <article className="tarjeta entra overflow-hidden" style={{ "--i": 1 } as React.CSSProperties}>
              <div className="p-[18px] pb-1.5">
                <h3 className="text-[28px]">Falsas</h3>
                <p className="mt-1 text-[13.5px] text-suave">
                  Tu serie normal: 2 pares de talla 5, 2 de 6, 4 de 7, 2 de 8 y 2 de 9
                </p>
              </div>
              <svg viewBox="0 0 300 130" aria-hidden="true" className="w-full">
                <g className="fill-tinta">
                  <rect x="24" y="66" width="40" height="40" rx="5" />
                  <rect x="82" y="66" width="40" height="40" rx="5" />
                  <rect x="140" y="26" width="40" height="80" rx="5" />
                  <rect x="198" y="66" width="40" height="40" rx="5" />
                  <rect x="256" y="66" width="30" height="40" rx="5" />
                </g>
                <g className="fill-vino">
                  <rect x="24" y="66" width="40" height="8" rx="3" />
                  <rect x="82" y="66" width="40" height="8" rx="3" />
                  <rect x="140" y="26" width="40" height="8" rx="3" />
                  <rect x="198" y="66" width="40" height="8" rx="3" />
                  <rect x="256" y="66" width="30" height="8" rx="3" />
                </g>
                <g fontSize="13" fontWeight="700" textAnchor="middle" className="fill-tinta font-sans">
                  <text x="44" y="124">talla 5</text>
                  <text x="102" y="124">talla 6</text>
                  <text x="160" y="124">talla 7</text>
                  <text x="218" y="124">talla 8</text>
                  <text x="271" y="124">talla 9</text>
                  <text x="44" y="58" fontSize="11">2 pares</text>
                  <text x="102" y="58" fontSize="11">2 pares</text>
                  <text x="160" y="18" fontSize="11">4 pares</text>
                  <text x="218" y="58" fontSize="11">2 pares</text>
                  <text x="269" y="58" fontSize="11">2 pares</text>
                </g>
              </svg>
              <div className="px-[18px] pb-[18px] pt-1.5">
                <Link href="/catalogo?cat=falsas" className="inline-flex min-h-11 items-center font-bold">
                  Ver falsas<span aria-hidden="true">&nbsp;→</span>
                </Link>
              </div>
            </article>

            <article className="tarjeta entra overflow-hidden" style={{ "--i": 2 } as React.CSSProperties}>
              <div className="p-[18px] pb-1.5">
                <h3 className="text-[28px]">Planchas y pegamento</h3>
                <p className="mt-1 text-[13.5px] text-suave">
                  Microporoso, cartón, Calzapeg: por plancha o unidad
                </p>
              </div>
              <svg viewBox="0 0 300 130" aria-hidden="true" className="w-full">
                <g stroke="rgba(0,0,0,.25)">
                  <path d="M30 70l70-26 70 26-70 26z" className="fill-vino" />
                  <path d="M30 70v10l70 26 70-26V70" className="fill-tinta" />
                  <path d="M60 50l70-26 70 26-70 26z" fill="var(--color-carton)" />
                  <path d="M60 50v8l70 26 70-26v-8" fill="var(--color-carton-lado)" />
                </g>
                <rect x="226" y="34" width="44" height="66" rx="8" className="fill-tinta" />
                <rect x="238" y="20" width="20" height="16" rx="3" className="fill-vino" />
              </svg>
              <div className="px-[18px] pb-[18px] pt-1.5">
                <Link href="/catalogo?cat=microporoso" className="inline-flex min-h-11 items-center font-bold">
                  Ver planchas<span aria-hidden="true">&nbsp;→</span>
                </Link>
              </div>
            </article>
          </div>
        </section>

        {/* Cómo comprar */}
        <section id="como-comprar" aria-labelledby="como" className="scroll-mt-4 bg-tinta text-fondo">
          <div className="mx-auto max-w-[1180px] px-5 py-14">
            <p className="etiqueta text-beige">Cómo comprar</p>
            <h2 id="como" className="mt-1.5 text-[clamp(36px,5vw,54px)] leading-none">
              Tres pasos y listo.
            </h2>
            <ol role="list" className="mt-8 grid gap-0 md:grid-cols-3">
              {PASOS.map((p, i) => (
                <li
                  key={p.n}
                  className={`flex gap-5 border-t border-fondo/20 py-6 md:flex-col md:gap-3 md:py-2 md:pr-8 ${
                    i > 0 ? "md:border-l md:border-t-0 md:pl-8" : "md:border-t-0"
                  }`}
                >
                  <span aria-hidden="true" className="font-display text-[54px] leading-none text-beige">
                    {p.n}
                  </span>
                  <div>
                    <h3 className="text-[26px]">{p.titulo}</h3>
                    <p className="mt-1 text-[14.5px] text-fondo/85">{p.texto}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
      <Pie />
      <NavInferior />
    </>
  );
}
