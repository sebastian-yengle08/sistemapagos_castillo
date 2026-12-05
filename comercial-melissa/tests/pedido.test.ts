import { describe, expect, it } from "vitest";
import { obtenerProducto } from "@/data/muestras";
import { SERIE_NORMAL_TACOS } from "@/domain/docena";
import { generarCodigoPedido, normalizarTelefono, validarPedido } from "@/domain/pedido";

const base = {
  nombre: "  Rosa   Quispe ",
  telefono: "987 654 321",
  entrega: "recojo",
  pago: "yape",
  lineas: [
    { slug: "taco-gucci-x5", cantidad: 1, composicion: SERIE_NORMAL_TACOS, tapilla: "camel" },
    { slug: "microporoso", cantidad: 3 },
  ],
};

describe("teléfono", () => {
  it("acepta formatos comunes", () => {
    expect(normalizarTelefono("987 654 321")).toBe("987654321");
    expect(normalizarTelefono("+51 987-654-321")).toBe("987654321");
  });
  it("rechaza lo que no es celular", () => {
    for (const x of ["12345", "887654321", "98765432", null, 987654321]) {
      expect(normalizarTelefono(x)).toBeNull();
    }
  });
});

describe("validarPedido", () => {
  it("acepta un pedido correcto y limpia el nombre", () => {
    const r = validarPedido(base, obtenerProducto);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.pedido.nombre).toBe("Rosa Quispe");
      expect(r.pedido.telefono).toBe("987654321");
      // sin precios definidos todavía: el total queda por confirmar
      expect(r.pedido.totalCentimos).toBeNull();
    }
  });

  it("ignora cualquier precio que mande el navegador", () => {
    const r = validarPedido(
      { ...base, lineas: [{ slug: "microporoso", cantidad: 2, precioCentimos: 1 }] },
      obtenerProducto,
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.pedido.lineas[0].precioUnitarioCentimos).toBeNull();
  });

  it("pide dirección solo si es envío", () => {
    expect(validarPedido({ ...base, entrega: "envio" }, obtenerProducto).ok).toBe(false);
    const r = validarPedido({ ...base, entrega: "envio", direccion: "Jr. Los Pinos 123" }, obtenerProducto);
    expect(r.ok).toBe(true);
  });

  it("rechaza una docena que no suma 12", () => {
    const r = validarPedido(
      { ...base, lineas: [{ slug: "taco-gucci-x5", cantidad: 1, composicion: { 4: 2, 6: 6, 8: 3 }, tapilla: "camel" }] },
      obtenerProducto,
    );
    expect(r.ok).toBe(false);
  });

  it("rechaza docenas repetidas en una sola línea y tapillas inventadas", () => {
    const linea = { slug: "taco-gucci-x5", composicion: SERIE_NORMAL_TACOS, tapilla: "camel" };
    expect(validarPedido({ ...base, lineas: [{ ...linea, cantidad: 2 }] }, obtenerProducto).ok).toBe(false);
    expect(validarPedido({ ...base, lineas: [{ ...linea, cantidad: 1, tapilla: "roja" }] }, obtenerProducto).ok).toBe(false);
  });

  it("rechaza productos inexistentes, cantidades raras y pedidos vacíos", () => {
    for (const lineas of [
      [{ slug: "no-existe", cantidad: 1 }],
      [{ slug: "microporoso", cantidad: 0 }],
      [{ slug: "microporoso", cantidad: 1.5 }],
      [{ slug: "microporoso", cantidad: 1000 }],
      [{ slug: "microporoso", cantidad: 1, composicion: { 4: 12 } }],
      [],
    ]) {
      expect(validarPedido({ ...base, lineas }, obtenerProducto).ok).toBe(false);
    }
  });

  it("no se rompe con entradas que no son un objeto", () => {
    for (const x of [null, undefined, "x", 5, []]) {
      expect(validarPedido(x, obtenerProducto).ok).toBe(false);
    }
  });

  it("indica qué campos fallaron", () => {
    const r = validarPedido({ ...base, nombre: "", telefono: "1", pago: "efectivo" }, obtenerProducto);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errores).sort()).toEqual(["nombre", "pago", "telefono"]);
  });
});

describe("código de pedido", () => {
  it("tiene la forma CM-XXXXXX sin caracteres confusos", () => {
    for (let i = 0; i < 50; i++) expect(generarCodigoPedido()).toMatch(/^CM-[A-HJ-NP-Z2-9]{6}$/);
  });
});
