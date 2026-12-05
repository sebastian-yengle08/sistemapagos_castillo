"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PanelListas } from "./PanelListas";
import { PanelPedidos } from "./PanelPedidos";
import { PanelProductos } from "./PanelProductos";

type Vista = "pedidos" | "productos" | "listas";

const VISTAS: readonly { id: Vista; texto: string }[] = [
  { id: "pedidos", texto: "Pedidos" },
  { id: "productos", texto: "Productos y stock" },
  { id: "listas", texto: "Marcas y gamas" },
];

/** Cabecera del panel: cambia de vista y cierra la sesión. Sin barra lateral. */
export function PanelContenedor() {
  const router = useRouter();
  const [vista, setVista] = useState<Vista>("pedidos");

  async function salir() {
    await fetch("/api/panel/entrar", { method: "DELETE" });
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <p className="etiqueta text-suave">Panel de la dueña</p>
        <button type="button" onClick={salir} className="btn btn-suave">
          Salir
        </button>
      </div>
      <nav aria-label="Secciones del panel" className="sin-barra -mx-5 flex gap-2 overflow-x-auto px-5">
        {VISTAS.map((v) => (
          <button
            key={v.id}
            type="button"
            className="chip"
            aria-pressed={vista === v.id}
            onClick={() => setVista(v.id)}
          >
            {v.texto}
          </button>
        ))}
      </nav>

      {vista === "pedidos" && <PanelPedidos />}
      {vista === "productos" && <PanelProductos />}
      {vista === "listas" && <PanelListas />}
    </div>
  );
}
