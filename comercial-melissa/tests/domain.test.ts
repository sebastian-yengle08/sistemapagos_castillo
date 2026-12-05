import { describe, expect, it } from "vitest";
import {
  SERIE_NORMAL_FALSAS,
  SERIE_NORMAL_TACOS,
  DOCENAS_ARMADAS_TACOS,
  agregarPar,
  esDocenaCompleta,
  faltan,
  mismaComposicion,
  quitarPar,
  totalPares,
  validarComposicion,
} from "@/domain/docena";
import { fraseComposicion } from "@/domain/frases";
import { formatearSoles, subtotalLinea, totalPedido } from "@/domain/precios";
import { siguienteEstado, textoAccionSiguiente } from "@/domain/estados";

describe("docena", () => {
  it("la serie normal de tacos suma 12 pares", () => {
    expect(totalPares(SERIE_NORMAL_TACOS)).toBe(12);
    expect(esDocenaCompleta(SERIE_NORMAL_TACOS)).toBe(true);
  });

  it("la serie normal de falsas suma 12 pares", () => {
    expect(totalPares(SERIE_NORMAL_FALSAS)).toBe(12);
  });

  it("las docenas ya armadas suman 12 pares", () => {
    for (const d of DOCENAS_ARMADAS_TACOS) expect(totalPares(d.composicion)).toBe(12);
  });

  it("no deja pasar de 12 pares", () => {
    const llena = agregarPar(SERIE_NORMAL_TACOS, 4);
    expect(totalPares(llena)).toBe(12);
    expect(llena).toBe(SERIE_NORMAL_TACOS);
  });

  it("no baja de 0 pares", () => {
    expect(quitarPar({}, 6)).toEqual({});
  });

  it("cuenta lo que falta", () => {
    expect(faltan({ 4: 2, 6: 3 })).toBe(7);
    expect(faltan(SERIE_NORMAL_TACOS)).toBe(0);
  });

  it("valida: solo exactamente 12", () => {
    expect(validarComposicion({ 4: 2, 6: 6, 8: 3 }, [4, 6, 8]).ok).toBe(false);
    expect(validarComposicion({ 4: 2, 6: 6, 8: 5 }, [4, 6, 8]).ok).toBe(false);
    expect(validarComposicion(SERIE_NORMAL_TACOS, [4, 6, 8]).ok).toBe(true);
  });

  it("rechaza bases que el producto no tiene", () => {
    expect(validarComposicion({ 5: 12 }, [4, 6, 8]).ok).toBe(false);
  });

  it("rechaza entradas que no son una composición", () => {
    for (const basura of [null, undefined, 12, "x", [], [12]]) {
      expect(validarComposicion(basura, [4, 6, 8]).ok).toBe(false);
    }
  });

  it("no cuenta dos veces el mismo valor escrito distinto", () => {
    expect(validarComposicion({ "6": 6, "06": 6 }, [4, 6, 8]).ok).toBe(false);
  });

  it("compara docenas ignorando los ceros", () => {
    expect(mismaComposicion({ 8: 12 }, { 4: 0, 8: 12 })).toBe(true);
    expect(mismaComposicion({ 8: 12 }, { 6: 12 })).toBe(false);
  });

  it("rechaza pares fraccionarios o negativos", () => {
    expect(validarComposicion({ 4: 13, 6: -1 }, [4, 6, 8]).ok).toBe(false);
    expect(validarComposicion({ 6: 11.5, 8: 0.5 }, [4, 6, 8]).ok).toBe(false);
  });
});

describe("frases", () => {
  it("serie normal de tacos", () => {
    expect(fraseComposicion(SERIE_NORMAL_TACOS, "base")).toBe(
      "2 pares de base 4, 6 de base 6 y 4 de base 8",
    );
  });

  it("serie normal de falsas, con total", () => {
    expect(fraseComposicion(SERIE_NORMAL_FALSAS, "talla", { conTotal: true })).toBe(
      "12 pares: 2 de talla 5, 2 de talla 6, 4 de talla 7, 2 de talla 8 y 2 de talla 9",
    );
  });

  it("una sola base", () => {
    expect(fraseComposicion({ 8: 12 }, "base")).toBe("12 pares de base 8");
  });

  it("dos bases", () => {
    expect(fraseComposicion({ 6: 6, 8: 6 }, "base")).toBe("6 pares de base 6 y 6 de base 8");
  });

  it("un solo par usa singular", () => {
    expect(fraseComposicion({ 4: 1 }, "base")).toBe("1 par de base 4");
  });

  it("vacía", () => {
    expect(fraseComposicion({}, "base")).toBe("Todavía sin pares");
  });
});

describe("precios", () => {
  it("formatea soles sin depender del idioma del equipo", () => {
    expect(formatearSoles(150000)).toBe("S/ 1,500.00");
    expect(formatearSoles(75050)).toBe("S/ 750.50");
    expect(formatearSoles(5)).toBe("S/ 0.05");
  });

  it("valores inválidos no producen textos rotos", () => {
    expect(formatearSoles(-150)).toBe("[S/ precio]");
    expect(formatearSoles(1250.5)).toBe("[S/ precio]");
    expect(formatearSoles(Number.NaN)).toBe("[S/ precio]");
  });

  it("una cantidad inválida no genera subtotal", () => {
    expect(subtotalLinea(1000, 0)).toBeNull();
    expect(subtotalLinea(1000, 2.5)).toBeNull();
    expect(subtotalLinea(1000, 3)).toBe(3000);
  });

  it("sin precio muestra el marcador", () => {
    expect(formatearSoles(null)).toBe("[S/ precio]");
  });

  it("el total es nulo si falta algún precio", () => {
    expect(totalPedido([1000, null])).toBeNull();
    expect(totalPedido([1000, 2500])).toBe(3500);
  });
});

describe("estados", () => {
  it("avanza un paso a la vez", () => {
    expect(siguienteEstado("recibido")).toBe("preparando");
    expect(siguienteEstado("listo")).toBe("entregado");
    expect(siguienteEstado("entregado")).toBeNull();
    expect(textoAccionSiguiente("preparando")).toBe("Pasar a: Listo");
  });
});
