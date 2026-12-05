"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { nombreProducto, obtenerProducto } from "@/data/muestras";
import { etiquetaTapilla } from "@/domain/docena";
import {
  ESTADOS,
  ETIQUETA_ESTADO,
  siguienteEstado,
  textoAccionSiguiente,
  type Estado,
} from "@/domain/estados";
import { fraseComposicion } from "@/domain/frases";
import { ETIQUETA_ENTREGA, ETIQUETA_PAGO } from "@/domain/pedido";
import { formatearSoles } from "@/domain/precios";
import type { PedidoGuardado } from "@/lib/pedidos-repo";

type Filtro = Estado | "todos";

function fechaLima(iso: string): string {
  return new Date(iso).toLocaleString("es-PE", {
    timeZone: "America/Lima",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function telefonoLegible(t: string): string {
  return t.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3");
}

export function PanelPedidos() {
  const router = useRouter();
  const [pedidos, setPedidos] = useState<PedidoGuardado[] | null>(null);
  const [modo, setModo] = useState<string>("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch("/api/panel/pedidos", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh(); // la sesión venció: vuelve a pedir la clave
        return;
      }
      const datos = await res.json();
      if (!res.ok) throw new Error(datos.error);
      setPedidos(datos.pedidos);
      setModo(datos.modo);
      setMensaje("");
    } catch {
      setMensaje("No pudimos actualizar los pedidos. Reintentaremos en un momento.");
    }
  }, [router]);

  useEffect(() => {
    // la carga inicial y el refresco cada 20 s consultan el servidor: es sincronizar con algo externo
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
    const t = setInterval(cargar, 20_000);
    return () => clearInterval(t);
  }, [cargar]);

  async function avanzar(p: PedidoGuardado) {
    const sig = siguienteEstado(p.estado);
    if (!sig || ocupado) return;
    setOcupado(p.codigo);
    try {
      const res = await fetch(`/api/panel/pedidos/${p.codigo}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: sig }),
      });
      const datos = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        setMensaje(datos.error ?? "No pudimos cambiar el estado.");
        await cargar();
        return;
      }
      setPedidos((ps) => ps?.map((x) => (x.codigo === p.codigo ? datos.pedido : x)) ?? ps);
      setMensaje(`Pedido ${p.codigo}: ${ETIQUETA_ESTADO[sig]}.`);
    } catch {
      setMensaje("No hay conexión. El estado no cambió.");
    } finally {
      setOcupado(null);
    }
  }

  const visibles = pedidos?.filter((p) => filtro === "todos" || p.estado === filtro) ?? [];
  const cuenta = (e: Estado) => pedidos?.filter((p) => p.estado === e).length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-4xl md:text-5xl">Pedidos</h1>
        <button type="button" onClick={cargar} className="btn btn-suave">
          Actualizar
        </button>
      </div>

      {modo === "memoria" && (
        <p className="rounded-2xl bg-ilustracion px-4 py-3 text-sm">
          Modo de prueba: los pedidos se guardan solo mientras el sistema está encendido. Se borran al reiniciarlo.
        </p>
      )}

      <p role="status" className="min-h-5 text-sm font-semibold text-vino">
        {mensaje}
      </p>

      <div role="group" aria-label="Filtrar por estado" className="sin-barra -mx-5 flex gap-2 overflow-x-auto px-5">
        <button type="button" className="chip" aria-pressed={filtro === "todos"} onClick={() => setFiltro("todos")}>
          Todos ({pedidos?.length ?? 0})
        </button>
        {ESTADOS.map((e) => (
          <button key={e} type="button" className="chip" aria-pressed={filtro === e} onClick={() => setFiltro(e)}>
            {ETIQUETA_ESTADO[e]} ({cuenta(e)})
          </button>
        ))}
      </div>

      {pedidos === null ? (
        <p className="text-suave">Cargando pedidos…</p>
      ) : visibles.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-linea p-8 text-center">
          <p className="font-display text-2xl">
            {pedidos.length === 0 ? "Todavía no hay pedidos" : "No hay pedidos en este estado"}
          </p>
          <p className="mt-1 text-sm text-suave">Cuando llegue uno, aparece aquí solo.</p>
        </div>
      ) : (
        <ul role="list" className="grid gap-4 md:grid-cols-2">
          {visibles.map((p) => (
            <li key={p.codigo} className="tarjeta flex flex-col gap-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-2xl">{p.codigo}</h2>
                  <p className="text-[13px] text-suave">{fechaLima(p.creado)}</p>
                </div>
                <span className="rounded-full bg-vino-10 px-3 py-1 text-sm font-bold text-vino">
                  {ETIQUETA_ESTADO[p.estado]}
                </span>
              </div>

              <div className="text-[15px]">
                <p className="font-bold">{p.nombre}</p>
                <a href={`tel:+51${p.telefono}`} className="inline-flex min-h-11 items-center font-semibold text-vino underline-offset-4 hover:underline">
                  {telefonoLegible(p.telefono)}
                </a>
                <p className="text-suave">
                  {ETIQUETA_ENTREGA[p.entrega]}
                  {p.direccion ? `: ${p.direccion}` : ""} · Paga con {ETIQUETA_PAGO[p.pago]}
                </p>
              </div>

              <ul role="list" className="flex flex-col gap-1.5 border-t border-linea pt-3 text-[14px]">
                {p.lineas.map((l, i) => {
                  const prod = obtenerProducto(l.slug);
                  const nombre = prod ? nombreProducto(prod) : l.slug;
                  return (
                    <li key={i}>
                      <span className="font-semibold">{nombre}</span>
                      <span className="text-suave">
                        {" — "}
                        {l.composicion && prod?.eje
                          ? `1 docena: ${fraseComposicion(l.composicion, prod.eje, { conTotal: prod.eje === "talla" })}${
                              l.tapilla ? ` · tapilla ${etiquetaTapilla(l.tapilla)}` : ""
                            }`
                          : `${l.cantidad} ${prod?.unidadVenta === "plancha" ? (l.cantidad === 1 ? "plancha" : "planchas") : l.cantidad === 1 ? "unidad" : "unidades"}`}
                      </span>
                    </li>
                  );
                })}
              </ul>

              <p className="flex items-baseline justify-between border-t border-linea pt-3">
                <span className="text-sm font-semibold text-suave">Total</span>
                <span className="font-display text-2xl">{formatearSoles(p.totalCentimos, "Por confirmar")}</span>
              </p>

              {siguienteEstado(p.estado) ? (
                <button
                  type="button"
                  onClick={() => avanzar(p)}
                  aria-disabled={ocupado !== null}
                  className="btn btn-vino btn-lg w-full"
                >
                  {ocupado === p.codigo ? "Guardando…" : textoAccionSiguiente(p.estado)}
                </button>
              ) : (
                <p className="text-center text-sm font-semibold text-exito">Pedido entregado</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
