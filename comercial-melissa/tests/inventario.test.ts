import { describe, expect, it, vi } from "vitest";
import {
  hayRepetido,
  totalesPorProducto,
  validarIdOpcional,
  validarNombre,
  validarStock,
} from "@/domain/inventario";

vi.mock("server-only", () => ({}));
const { repoCatalogoMemoria } = await import("@/lib/catalogo-repo");

describe("nombres de marcas y gamas", () => {
  it("limpia espacios y exige de 2 a 40 letras", () => {
    expect(validarNombre("  Gucci   Plus ")).toEqual({ ok: true, valor: "Gucci Plus" });
    for (const x of ["", " ", "a", "x".repeat(41), null, 5]) expect(validarNombre(x).ok).toBe(false);
  });

  it("detecta repetidos sin importar mayúsculas ni tildes", () => {
    const items = [{ id: 1, nombre: "Económica" }];
    expect(hayRepetido(items, "economica")).toBe(true);
    expect(hayRepetido(items, "ECONÓMICA")).toBe(true);
    expect(hayRepetido(items, "Media")).toBe(false);
    expect(hayRepetido(items, "economica", 1)).toBe(false); // renombrarse a sí mismo
  });
});

describe("stock", () => {
  it("vacío significa que no se controla", () => {
    for (const x of [null, undefined, ""]) expect(validarStock(x)).toEqual({ ok: true, valor: null });
  });
  it("acepta enteros de 0 en adelante, también como texto", () => {
    expect(validarStock(0)).toEqual({ ok: true, valor: 0 });
    expect(validarStock("25")).toEqual({ ok: true, valor: 25 });
  });
  it("rechaza lo demás", () => {
    for (const x of [-1, 1.5, "abc", "1.5", "-3", 100_001, Number.NaN, {}]) expect(validarStock(x).ok).toBe(false);
  });
  it("valida ids opcionales", () => {
    expect(validarIdOpcional("")).toEqual({ ok: true, valor: null });
    expect(validarIdOpcional("7")).toEqual({ ok: true, valor: 7 });
    for (const x of [0, -2, 1.5, "x"]) expect(validarIdOpcional(x).ok).toBe(false);
  });
});

describe("totales por producto", () => {
  it("junta las líneas del mismo producto", () => {
    expect(
      totalesPorProducto([
        { slug: "a", cantidad: 1 },
        { slug: "b", cantidad: 3 },
        { slug: "a", cantidad: 1 },
      ]),
    ).toEqual([
      { slug: "a", cantidad: 2 },
      { slug: "b", cantidad: 3 },
    ]);
  });
});

describe("repositorio de catálogo (memoria)", () => {
  it("crea, renombra y evita repetidos", async () => {
    const r = repoCatalogoMemoria();
    const m = await r.crear("marcas", "Gucci");
    expect(m.ok).toBe(true);
    expect((await r.crear("marcas", "gucci")).ok).toBe(false);
    expect((await r.crear("gamas", "Gucci")).ok).toBe(true); // otra lista: sí se puede
    if (m.ok) {
      expect((await r.renombrar("marcas", m.valor.id, "Gucci Pro")).ok).toBe(true);
      expect((await r.renombrar("marcas", 999, "Otra")).ok).toBe(false);
    }
  });

  it("al quitar una marca, los productos quedan sin marca", async () => {
    const r = repoCatalogoMemoria();
    const m = await r.crear("marcas", "Gucci");
    if (!m.ok) throw new Error();
    await r.guardarAjuste("taco-gucci-x5", { marcaId: m.valor.id, gamaId: null, stock: 4 });
    expect(await r.eliminar("marcas", m.valor.id)).toBe(true);
    expect((await r.ajustes())["taco-gucci-x5"]).toEqual({ marcaId: null, gamaId: null, stock: 4 });
    expect(await r.eliminar("marcas", m.valor.id)).toBe(false);
  });

  it("no acepta una marca que no existe", async () => {
    const r = repoCatalogoMemoria();
    expect((await r.guardarAjuste("microporoso", { marcaId: 42, gamaId: null, stock: null })).ok).toBe(false);
  });

  it("sin stock controlado, descontar siempre pasa y no cambia nada", async () => {
    const r = repoCatalogoMemoria();
    expect(await r.descontar([{ slug: "microporoso", cantidad: 500 }])).toEqual({ ok: true });
    expect((await r.ajustes())["microporoso"]).toBeUndefined();
  });

  it("con stock, descuenta y rechaza lo que no alcanza sin descontar nada", async () => {
    const r = repoCatalogoMemoria();
    await r.guardarAjuste("microporoso", { marcaId: null, gamaId: null, stock: 5 });
    await r.guardarAjuste("carton", { marcaId: null, gamaId: null, stock: 1 });

    const falla = await r.descontar([
      { slug: "microporoso", cantidad: 3 },
      { slug: "carton", cantidad: 2 },
    ]);
    expect(falla).toEqual({ ok: false, slug: "carton", disponible: 1 });
    expect((await r.ajustes())["microporoso"].stock).toBe(5); // todo o nada

    expect(await r.descontar([{ slug: "microporoso", cantidad: 5 }])).toEqual({ ok: true });
    expect((await r.ajustes())["microporoso"].stock).toBe(0);
    expect((await r.descontar([{ slug: "microporoso", cantidad: 1 }])).ok).toBe(false);
  });

  it("devolver repone el stock controlado", async () => {
    const r = repoCatalogoMemoria();
    await r.guardarAjuste("microporoso", { marcaId: null, gamaId: null, stock: 2 });
    await r.descontar([{ slug: "microporoso", cantidad: 2 }]);
    await r.devolver([{ slug: "microporoso", cantidad: 2 }]);
    expect((await r.ajustes())["microporoso"].stock).toBe(2);
  });
});
