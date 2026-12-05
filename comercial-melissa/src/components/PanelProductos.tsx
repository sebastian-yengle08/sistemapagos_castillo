"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import type { Item } from "@/domain/inventario";

type Fila = {
  slug: string;
  nombre: string;
  unidad: string;
  marcaId: number | null;
  gamaId: number | null;
  stock: number | null;
};

export function PanelProductos() {
  const router = useRouter();
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [marcas, setMarcas] = useState<Item[]>([]);
  const [gamas, setGamas] = useState<Item[]>([]);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try {
      const res = await fetch("/api/panel/productos", { cache: "no-store" });
      if (res.status === 401) return router.refresh();
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setFilas(d.productos);
      setMarcas(d.marcas);
      setGamas(d.gamas);
      setError("");
    } catch {
      setError("No pudimos cargar los productos.");
    }
  }, [router]);

  useEffect(() => {
    // carga inicial desde el servidor
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-4xl md:text-5xl">Productos</h1>
        <p className="mt-1 text-sm text-suave">
          Elige la marca y la gama de cada producto. El stock es opcional: si lo dejas vacío, no se controla.
          Se cuenta en la unidad de venta (docenas, planchas o unidades).
        </p>
      </div>
      {error && (
        <p role="alert" className="rounded-2xl bg-vino-10 px-4 py-3 text-sm font-semibold text-vino">
          {error}
        </p>
      )}
      {filas === null ? (
        <p className="text-suave">Cargando productos…</p>
      ) : (
        <ul role="list" className="grid gap-4 md:grid-cols-2">
          {filas.map((f) => (
            <FilaProducto key={f.slug} fila={f} marcas={marcas} gamas={gamas} />
          ))}
        </ul>
      )}
    </div>
  );
}

function FilaProducto({ fila, marcas, gamas }: { fila: Fila; marcas: Item[]; gamas: Item[] }) {
  const [marca, setMarca] = useState(fila.marcaId?.toString() ?? "");
  const [gama, setGama] = useState(fila.gamaId?.toString() ?? "");
  const [stock, setStock] = useState(fila.stock?.toString() ?? "");
  const [mensaje, setMensaje] = useState("");
  const [esError, setEsError] = useState(false);
  const [guardando, setGuardando] = useState(false);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (guardando) return;
    setGuardando(true);
    setMensaje("");
    try {
      const res = await fetch(`/api/panel/productos/${fila.slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marcaId: marca || null, gamaId: gama || null, stock: stock.trim() || null }),
      });
      const d = await res.json().catch(() => ({}));
      setEsError(!res.ok);
      setMensaje(res.ok ? "Guardado." : (d.error ?? "No pudimos guardar."));
    } catch {
      setEsError(true);
      setMensaje("No hay conexión. No se guardó.");
    } finally {
      setGuardando(false);
    }
  }

  const id = `p-${fila.slug}`;
  return (
    <li className="tarjeta p-4">
      <form onSubmit={guardar} className="flex flex-col gap-3" noValidate>
        <div>
          <h2 className="text-2xl">{fila.nombre}</h2>
          <p className="text-[13px] text-suave">Se vende por {fila.unidad.toLowerCase()}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor={`${id}-marca`} className="mb-1 block text-sm font-semibold">
              Marca
            </label>
            <select id={`${id}-marca`} value={marca} onChange={(e) => setMarca(e.target.value)} className="caja">
              <option value="">Sin marca</option>
              {marcas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-gama`} className="mb-1 block text-sm font-semibold">
              Gama
            </label>
            <select id={`${id}-gama`} value={gama} onChange={(e) => setGama(e.target.value)} className="caja">
              <option value="">Sin gama</option>
              {gamas.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div>
          <label htmlFor={`${id}-stock`} className="mb-1 block text-sm font-semibold">
            Stock ({fila.unidad.toLowerCase()}s)
          </label>
          <input
            id={`${id}-stock`}
            inputMode="numeric"
            placeholder="No se controla"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            aria-invalid={esError}
            className="caja"
          />
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" aria-disabled={guardando} className="btn btn-vino">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
          <p role="status" className={`text-sm font-semibold ${esError ? "text-vino" : "text-exito"}`}>
            {mensaje}
          </p>
        </div>
      </form>
    </li>
  );
}
