"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Item, Lista } from "@/domain/inventario";

const TEXTOS: Record<Lista, { titulo: string; uno: string; ayuda: string }> = {
  marcas: { titulo: "Marcas", uno: "marca", ayuda: "Por ejemplo, la marca del taco o del pegamento." },
  gamas: { titulo: "Gamas", uno: "gama", ayuda: "Por ejemplo, económica, media o alta." },
};

export function PanelListas() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-4xl md:text-5xl">Marcas y gamas</h1>
      <div className="grid gap-6 md:grid-cols-2">
        <Seccion lista="marcas" />
        <Seccion lista="gamas" />
      </div>
    </div>
  );
}

function Seccion({ lista }: { lista: Lista }) {
  const router = useRouter();
  const t = TEXTOS[lista];
  const [items, setItems] = useState<Item[] | null>(null);
  const [nuevo, setNuevo] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const res = await fetch(`/api/panel/listas/${lista}`, { cache: "no-store" });
      if (res.status === 401) return router.refresh();
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setItems(d.items);
    } catch {
      setMensaje("No pudimos cargar la lista.");
    }
  }, [lista, router]);

  useEffect(() => {
    // carga inicial desde el servidor
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setMensaje("");
    try {
      const res = await fetch(`/api/panel/listas/${lista}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nuevo }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setMensaje(d.error ?? "No pudimos guardar.");
      setNuevo("");
      await cargar();
      setMensaje(`Agregamos "${d.item.nombre}".`);
    } catch {
      setMensaje("No hay conexión. No se guardó.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section aria-labelledby={`h-${lista}`} className="tarjeta flex flex-col gap-4 p-5">
      <div>
        <h2 id={`h-${lista}`} className="text-3xl">
          {t.titulo}
        </h2>
        <p className="text-sm text-suave">{t.ayuda}</p>
      </div>

      <form onSubmit={agregar} className="flex gap-2" noValidate>
        <div className="flex-1">
          <label htmlFor={`nuevo-${lista}`} className="sr-only">
            Nombre de la {t.uno} nueva
          </label>
          <input
            id={`nuevo-${lista}`}
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            maxLength={40}
            placeholder={`Nueva ${t.uno}`}
            className="caja"
          />
        </div>
        <button type="submit" aria-disabled={ocupado} className="btn btn-vino">
          Agregar
        </button>
      </form>

      <p role="status" className="min-h-5 text-sm font-semibold text-vino">
        {mensaje}
      </p>

      {items === null ? (
        <p className="text-suave">Cargando…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-suave">Todavía no hay {t.titulo.toLowerCase()}.</p>
      ) : (
        <ul role="list" className="flex flex-col divide-y divide-linea">
          {items.map((i) => (
            <Fila key={i.id} lista={lista} item={i} alCambiar={cargar} avisar={setMensaje} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Fila({
  lista,
  item,
  alCambiar,
  avisar,
}: {
  lista: Lista;
  item: Item;
  alCambiar: () => Promise<void>;
  avisar: (m: string) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(item.nombre);
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function llamar(metodo: "PATCH" | "DELETE") {
    if (ocupado) return;
    setOcupado(true);
    try {
      const res = await fetch(`/api/panel/listas/${lista}/${item.id}`, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: metodo === "PATCH" ? JSON.stringify({ nombre }) : undefined,
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return avisar(d.error ?? "No pudimos guardar.");
      setEditando(false);
      setConfirmando(false);
      avisar(metodo === "DELETE" ? `Quitamos "${item.nombre}".` : "Nombre cambiado.");
      await alCambiar();
    } catch {
      avisar("No hay conexión. No se guardó.");
    } finally {
      setOcupado(false);
    }
  }

  if (editando) {
    return (
      <li className="flex items-center gap-2 py-2">
        <label htmlFor={`n-${lista}-${item.id}`} className="sr-only">
          Nuevo nombre de {item.nombre}
        </label>
        <input
          id={`n-${lista}-${item.id}`}
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={40}
          className="caja"
          autoFocus
        />
        <button type="button" onClick={() => llamar("PATCH")} aria-disabled={ocupado} className="btn btn-vino">
          Guardar
        </button>
        <button type="button" onClick={() => { setEditando(false); setNombre(item.nombre); }} className="btn btn-suave">
          Cancelar
        </button>
      </li>
    );
  }

  return (
    <li className="flex flex-wrap items-center justify-between gap-2 py-1">
      <span className="font-semibold">{item.nombre}</span>
      <span className="flex items-center">
        {confirmando ? (
          <>
            <button type="button" onClick={() => llamar("DELETE")} aria-disabled={ocupado} className="min-h-11 px-3 text-sm font-bold text-vino">
              Sí, quitar
            </button>
            <button type="button" onClick={() => setConfirmando(false)} className="min-h-11 px-3 text-sm font-semibold text-suave">
              No
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => setEditando(true)} className="min-h-11 px-3 text-sm font-semibold text-vino underline-offset-4 hover:underline" aria-label={`Cambiar el nombre de ${item.nombre}`}>
              Cambiar nombre
            </button>
            <button type="button" onClick={() => setConfirmando(true)} className="min-h-11 px-3 text-sm font-semibold text-suave underline-offset-4 hover:underline" aria-label={`Quitar ${item.nombre}`}>
              Quitar
            </button>
          </>
        )}
      </span>
    </li>
  );
}
