"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { nombreProducto, type Producto } from "@/data/muestras";
import {
  DOCENAS_ARMADAS_TACOS,
  PARES_POR_DOCENA,
  SERIE_NORMAL_FALSAS,
  SERIE_NORMAL_TACOS,
  TAPILLAS,
  agregarPar,
  esDocenaCompleta,
  faltan,
  mismaComposicion,
  paresDe,
  quitarPar,
  totalPares,
  type Composicion,
} from "@/domain/docena";
import { fraseComposicion } from "@/domain/frases";
import { formatearSoles } from "@/domain/precios";
import { agregarAlCarrito } from "@/lib/carrito";
import { urlWhatsApp } from "@/lib/config";
import { useDisponibilidad } from "@/lib/disponibilidad";
import { ContadorCarrito } from "./ContadorCarrito";
import { IconoAtras, IconoCheck, IconoMas, IconoMenos } from "./Iconos";
import { ImagenProducto } from "./ImagenProducto";

const COLOR_BASE: Record<number, string> = {
  4: "var(--color-base4)",
  6: "var(--color-vino)",
  8: "var(--color-tinta)",
};

export function ArmadorDocena({ producto }: { producto: Producto }) {
  const { marca, gama, agotado } = useDisponibilidad(producto.slug);
  const eje = producto.eje ?? "base";
  const esTaco = eje === "base";
  const nombre = nombreProducto(producto);
  const serieNormal = esTaco ? SERIE_NORMAL_TACOS : SERIE_NORMAL_FALSAS;

  const [c, setC] = useState<Composicion>({});
  const [enviando, setEnviando] = useState(false);
  const [agregada, setAgregada] = useState(false);
  const avisoRef = useRef<HTMLDivElement>(null);
  const [tapilla, setTapilla] = useState<(typeof TAPILLAS)[number]["id"]>("camel");

  const serieAplicada = mismaComposicion(c, serieNormal);
  const urlDudas = urlWhatsApp(`Hola, tengo dudas para armar mi docena de ${nombre}.`);
  const total = totalPares(c);
  const completa = esDocenaCompleta(c);
  const falta = faltan(c);
  const colorEstado = completa ? "var(--color-exito)" : "var(--color-vino)";
  const tapillaNombre = TAPILLAS.find((t) => t.id === tapilla)?.etiqueta.toLowerCase() ?? "";
  const resumen =
    fraseComposicion(c, eje, { conTotal: !esTaco }) + (esTaco ? ` · tapilla ${tapillaNombre}` : "");

  function agregarAlPedido() {
    if (!completa || enviando || agotado) return;
    setEnviando(true); // un doble toque no debe crear dos docenas
    agregarAlCarrito({
      slug: producto.slug,
      cantidad: 1,
      composicion: c,
      tapilla: esTaco ? tapilla : undefined,
    });
    setAgregada(true);
    // el botón pulsado desaparece: el foco pasa al aviso para no perderse
    setTimeout(() => avisoRef.current?.focus(), 0);
  }

  function armarOtra() {
    setC({});
    setAgregada(false);
    setEnviando(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      {/* Barra superior: atrás, título, bolsa */}
      <div className="mx-auto flex w-full max-w-[1100px] items-center justify-between px-5 pt-4">
        <Link
          href="/catalogo"
          aria-label="Volver al catálogo"
          className="btn !min-h-11 !w-11 !p-0 border border-tinta/20"
        >
          <IconoAtras />
        </Link>
        <p className="font-display text-[22px]">Armar mi docena</p>
        <ContadorCarrito />
      </div>

      <div className="mx-auto w-full max-w-[1100px] flex-1 md:grid md:grid-cols-[minmax(0,1fr)_minmax(380px,460px)] md:items-start md:gap-x-12 md:px-5 md:pt-6">
        {/* Producto, foto y avance */}
        <section aria-labelledby="titulo-producto" className="px-5 pt-4 md:sticky md:top-6 md:row-span-2 md:px-0 md:pt-0">
          <h1 id="titulo-producto" className="break-words text-[30px] leading-none md:text-[40px]">
            {nombre}
          </h1>
          <p className="mt-1 text-[13px] text-suave">
            {[marca, gama].filter(Boolean).map((t) => `${t} · `)}
            {esTaco ? `Medida ${producto.medida} · ` : `${producto.detalle} · `}1 docena = {PARES_POR_DOCENA} pares
          </p>
          {agotado && (
            <p className="mt-2 rounded-2xl bg-vino-10 px-4 py-2.5 text-sm font-semibold text-vino">
              Este producto está agotado por ahora. Vuelve pronto.
            </p>
          )}

          <ImagenProducto
            src={producto.fotoUrl}
            alt={nombre}
            categoria={producto.categoria}
            neutro
            glifo={56}
            etiqueta={`Aquí va la foto ${esTaco ? "del taco" : "de la falsa"}`}
            prioridad
            className="-mx-5 mt-4 h-[38svh] min-h-[240px] md:mx-0 md:h-[400px] md:rounded-2xl"
          />

          <div
            role="progressbar"
            aria-label="Pares de la docena"
            aria-valuemin={0}
            aria-valuemax={PARES_POR_DOCENA}
            aria-valuenow={total}
            aria-valuetext={`${total} de ${PARES_POR_DOCENA} pares`}
            className="mt-4 h-1.5 overflow-hidden rounded-full bg-linea"
          >
            <div
              className="h-full origin-left rounded-full transition-[transform,background-color] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{ transform: `scaleX(${total / PARES_POR_DOCENA})`, background: colorEstado }}
            />
          </div>
          <p role="status" className="sr-only">
            Llevas {total} de {PARES_POR_DOCENA} pares.{" "}
            {completa ? "Docena completa." : falta === 1 ? "Falta 1 par." : `Faltan ${falta} pares.`}
          </p>
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <p className="text-[15px] font-bold">
              Llevas {total} de {PARES_POR_DOCENA} pares
            </p>
            {completa ? (
              <p className="text-[13px] font-bold" style={{ color: colorEstado }}>
                Docena completa
              </p>
            ) : null}
          </div>
        </section>

        {/* Controles */}
        <section aria-label="Arma tu docena" className="px-5 pt-4 md:px-0 md:pt-0">
          {/* una vez elegida, la serie normal baja de peso: el botón lleno queda para "Agregar a mi pedido" */}
          <button
            type="button"
            onClick={() => setC(serieNormal)}
            className={`btn btn-lg w-full ${serieAplicada ? "btn-borde" : "btn-vino"}`}
          >
            {serieAplicada ? (
              <>
                <IconoCheck size={18} />
                Serie normal elegida
              </>
            ) : (
              "Usar serie normal (un toque)"
            )}
          </button>
          <p className="mt-1.5 text-center text-[13px] text-suave">
            {fraseComposicion(serieNormal, eje, { conTotal: !esTaco })}
          </p>
          {urlDudas && (
            <p className="mt-1 text-center text-[13px]">
              <a href={urlDudas} className="inline-flex min-h-11 items-center font-semibold text-vino underline underline-offset-4">
                ¿Dudas de qué serie pedir? Escríbenos
              </a>
            </p>
          )}

          {esTaco ? (
            <div className="mt-4">
              <h2 className="mb-2 font-sans text-[13px] font-bold tracking-normal">
                O elige una docena ya armada
              </h2>
              <div className="flex flex-wrap gap-2">
                {DOCENAS_ARMADAS_TACOS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="chip"
                    aria-pressed={mismaComposicion(c, d.composicion)}
                    onClick={() => setC(d.composicion)}
                  >
                    {d.etiqueta}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <h2 className="mb-2 mt-5 font-sans text-[13px] font-bold tracking-normal">
            {esTaco ? "O arma par por par" : "Pares por talla"}
          </h2>
          <ul role="list" className="flex flex-col gap-2">
            {producto.valoresEje.map((valor) => {
              const n = paresDe(c, valor);
              const etiqueta = `${esTaco ? "Base" : "Talla"} ${valor}`;
              const alto = esTaco ? 10 + (valor - 4) * 4.5 : 22;
              return (
                <li
                  key={valor}
                  role="group"
                  aria-label={`${etiqueta}, ${n} ${n === 1 ? "par" : "pares"}`}
                  className="tarjeta flex min-h-[58px] flex-wrap items-center justify-between gap-y-2 py-1.5 pl-4 pr-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      aria-hidden="true"
                      className="w-3.5 rounded-[3px]"
                      style={{ height: alto, background: esTaco ? COLOR_BASE[valor] : "var(--color-tinta)" }}
                    />
                    <span className="font-display text-[22px]">{etiqueta}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="contador-btn"
                      aria-label={`Quitar un par de ${etiqueta.toLowerCase()}`}
                      aria-disabled={n === 0}
                      onClick={() => setC((x) => quitarPar(x, valor))}
                    >
                      <IconoMenos />
                    </button>
                    <div className="min-w-12 text-center">
                      <div className="font-display text-[28px] leading-none tabular-nums">{n}</div>
                      <div className="text-[11.5px] text-suave">pares</div>
                    </div>
                    <button
                      type="button"
                      className="contador-btn mas"
                      aria-label={`Agregar un par de ${etiqueta.toLowerCase()}`}
                      aria-disabled={completa}
                      onClick={() => setC((x) => agregarPar(x, valor))}
                    >
                      <IconoMas />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {esTaco ? (
            <fieldset className="mt-5">
              <legend className="mb-2 text-[13px] font-bold">Tapilla</legend>
              <div className="flex gap-2">
                {TAPILLAS.map((t) => {
                  const on = t.id === tapilla;
                  return (
                    <label
                      key={t.id}
                      className={`flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border-[1.5px] text-sm font-semibold transition-[transform,background-color,border-color] duration-150 active:scale-[0.97] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vino ${
                        on ? "border-vino bg-vino-10" : "border-linea bg-tarjeta"
                      }`}
                    >
                      <input
                        type="radio"
                        name="tapilla"
                        value={t.id}
                        checked={on}
                        onChange={() => setTapilla(t.id)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className="h-4 w-4 rounded-[4px] border-[1.5px] border-tinta"
                        style={{ background: t.color }}
                      />
                      {on ? <IconoCheck size={16} /> : null}
                      {t.etiqueta}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
        </section>

        {/* Resumen y acción */}
        <section
          aria-label="Resumen de la docena"
          className="sticky bottom-0 mt-5 border-t border-linea bg-tarjeta px-5 pb-3 pt-2.5 md:static md:mt-5 md:rounded-[22px] md:border md:px-5"
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <p className="flex-1 text-[12.5px] leading-snug text-suave">
              {total > 0 ? `1 docena: ${resumen}` : "Elige cómo armar tu docena"}
            </p>
            <p className="whitespace-nowrap font-display text-[22px] leading-none">
              {formatearSoles(producto.precioCentimos, "[S/ total]")}
            </p>
          </div>
          {agregada ? (
            <div ref={avisoRef} tabIndex={-1} role="status" className="outline-none">
              <p className="mb-2 flex items-center gap-2 text-[15px] font-bold" style={{ color: "var(--color-exito)" }}>
                <IconoCheck size={18} />1 docena agregada a tu pedido
              </p>
              <div className="flex gap-2">
                <button type="button" onClick={armarOtra} className="btn btn-borde flex-1">
                  Armar otra
                </button>
                <Link href="/pedido" className="btn btn-vino flex-1">
                  Ir a mi pedido
                </Link>
              </div>
            </div>
          ) : agotado ? (
            <button type="button" aria-disabled="true" className="btn btn-suave btn-lg w-full">
              Agotado por ahora
            </button>
          ) : completa ? (
            <button
              type="button"
              onClick={agregarAlPedido}
              disabled={enviando}
              className="btn btn-vino btn-lg w-full"
            >
              Agregar a mi pedido{esTaco ? ` · tapilla ${tapillaNombre}` : ""}
            </button>
          ) : (
            <button type="button" aria-disabled="true" className="btn btn-suave btn-lg w-full">
              {falta === 1 ? "Falta 1 par" : `Faltan ${falta} pares`}
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
