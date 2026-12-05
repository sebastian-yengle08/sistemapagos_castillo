import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Acceso al panel de la dueña con una clave compartida (PANEL_CLAVE). Es la versión
 * simple para empezar; el plan es cambiarla por Supabase Auth con perfiles.
 * Sin PANEL_CLAVE el panel queda cerrado para todos: nunca hay clave por defecto.
 */
export const COOKIE_PANEL = "cm-panel";
const MIN_CLAVE = 8;

function clave(): string | null {
  const c = process.env.PANEL_CLAVE;
  return c && c.length >= MIN_CLAVE ? c : null;
}

export function panelConfigurado(): boolean {
  return clave() !== null;
}

/** Valor de la cookie: derivado de la clave, así la clave misma nunca viaja de vuelta. */
export function tokenPanel(): string | null {
  const c = clave();
  return c ? createHmac("sha256", c).update("cm-panel-v1").digest("hex") : null;
}

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function claveCorrecta(intento: unknown): boolean {
  const c = clave();
  if (!c || typeof intento !== "string") return false;
  // se comparan los HMAC para que el largo de la clave no se pueda adivinar
  const h = (s: string) => createHmac("sha256", "cm-cmp").update(s).digest("hex");
  return iguales(h(intento), h(c));
}

export function valorCookie(cookies: string | null, nombre = COOKIE_PANEL): string | null {
  if (!cookies) return null;
  for (const parte of cookies.split(";")) {
    const i = parte.indexOf("=");
    if (i > 0 && parte.slice(0, i).trim() === nombre) return parte.slice(i + 1).trim();
  }
  return null;
}

export function esTokenValido(valor: string | null | undefined): boolean {
  const t = tokenPanel();
  return !!t && !!valor && iguales(valor, t);
}

export function panelAutorizado(request: Request): boolean {
  return esTokenValido(valorCookie(request.headers.get("cookie")));
}

/* Freno simple a los intentos: 5 fallos cada 15 minutos (por proceso). */
const VENTANA_MS = 15 * 60 * 1000;
const MAX_FALLOS = 5;
const g = globalThis as unknown as { __fallosPanel?: number[] };

export function demasiadosIntentos(ahora = Date.now()): boolean {
  const fallos = (g.__fallosPanel ??= []).filter((t) => ahora - t < VENTANA_MS);
  g.__fallosPanel = fallos;
  return fallos.length >= MAX_FALLOS;
}

export function anotarFallo(ahora = Date.now()) {
  (g.__fallosPanel ??= []).push(ahora);
}
