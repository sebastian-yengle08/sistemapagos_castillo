import { beforeEach, describe, expect, it, vi } from "vitest";
import { obtenerProducto } from "@/data/muestras";
import { validarPedido } from "@/domain/pedido";

vi.mock("server-only", () => ({}));

const { repoMemoria } = await import("@/lib/pedidos-repo");
const auth = await import("@/lib/panel-auth");

const pedido = (() => {
  const r = validarPedido(
    {
      nombre: "Rosa Quispe",
      telefono: "987654321",
      entrega: "recojo",
      pago: "yape",
      lineas: [{ slug: "microporoso", cantidad: 2 }],
    },
    obtenerProducto,
  );
  if (!r.ok) throw new Error("pedido de prueba inválido");
  return r.pedido;
})();

describe("repositorio de pedidos (memoria)", () => {
  it("crea con código y estado Recibido, el más nuevo primero", async () => {
    const repo = repoMemoria();
    const a = await repo.crear(pedido);
    await new Promise((r) => setTimeout(r, 5));
    const b = await repo.crear(pedido);
    expect(a.codigo).toMatch(/^CM-/);
    expect(a.estado).toBe("recibido");
    expect((await repo.listar()).map((p) => p.codigo)).toEqual([b.codigo, a.codigo]);
  });

  it("avanza un paso a la vez y no se salta estados", async () => {
    const repo = repoMemoria();
    const { codigo } = await repo.crear(pedido);
    expect(await repo.avanzar(codigo, "listo")).toEqual({ ok: false, motivo: "paso-invalido" });
    const r = await repo.avanzar(codigo, "preparando");
    expect(r.ok && r.pedido.estado).toBe("preparando");
    expect(await repo.avanzar(codigo, "preparando")).toEqual({ ok: false, motivo: "paso-invalido" });
  });

  it("no retrocede ni pasa de Entregado", async () => {
    const repo = repoMemoria();
    const { codigo } = await repo.crear(pedido);
    for (const e of ["preparando", "listo", "entregado"] as const) await repo.avanzar(codigo, e);
    expect(await repo.avanzar(codigo, "recibido")).toEqual({ ok: false, motivo: "paso-invalido" });
  });

  it("avisa cuando el pedido no existe", async () => {
    expect(await repoMemoria().avanzar("CM-AAAAAA", "preparando")).toEqual({ ok: false, motivo: "no-existe" });
  });
});

describe("acceso al panel", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    (globalThis as { __fallosPanel?: number[] }).__fallosPanel = [];
  });

  it("sin PANEL_CLAVE queda cerrado para todos", () => {
    vi.stubEnv("PANEL_CLAVE", "");
    expect(auth.panelConfigurado()).toBe(false);
    expect(auth.claveCorrecta("")).toBe(false);
    expect(auth.tokenPanel()).toBeNull();
    expect(auth.esTokenValido("cualquiera")).toBe(false);
  });

  it("una clave demasiado corta no cuenta", () => {
    vi.stubEnv("PANEL_CLAVE", "corta");
    expect(auth.panelConfigurado()).toBe(false);
  });

  it("acepta solo la clave correcta y su cookie", () => {
    vi.stubEnv("PANEL_CLAVE", "clave-de-prueba");
    expect(auth.claveCorrecta("clave-de-prueba")).toBe(true);
    expect(auth.claveCorrecta("otra-clave")).toBe(false);
    expect(auth.claveCorrecta(null)).toBe(false);
    const t = auth.tokenPanel() as string;
    expect(t).not.toContain("clave-de-prueba");
    expect(auth.esTokenValido(t)).toBe(true);
    const otroFinal = t.endsWith("0") ? "1" : "0";
    expect(auth.esTokenValido(t.slice(0, -1) + otroFinal)).toBe(false);
    expect(auth.esTokenValido(null)).toBe(false);
  });

  it("lee la cookie entre otras", () => {
    expect(auth.valorCookie("a=1; cm-panel=xyz; b=2")).toBe("xyz");
    expect(auth.valorCookie("a=1")).toBeNull();
    expect(auth.valorCookie(null)).toBeNull();
  });

  it("frena después de 5 intentos fallidos", () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 5; i++) auth.anotarFallo(t0);
    expect(auth.demasiadosIntentos(t0 + 1000)).toBe(true);
    expect(auth.demasiadosIntentos(t0 + 16 * 60 * 1000)).toBe(false);
  });
});
