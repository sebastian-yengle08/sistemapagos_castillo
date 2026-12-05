/** Datos del negocio que aún no existen: se dejan vacíos, nunca inventados. */
const WHATSAPP = (process.env.NEXT_PUBLIC_WHATSAPP ?? "").replace(/\D/g, "");

/** null mientras Erika no entregue su número: el botón simplemente no aparece. */
export function urlWhatsApp(mensaje?: string): string | null {
  if (!WHATSAPP) return null;
  return mensaje
    ? `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(mensaje)}`
    : `https://wa.me/${WHATSAPP}`;
}

/** Número de Yape de Erika. Vacío hasta que lo entregue: nunca se inventa. */
export const YAPE_NUMERO = (process.env.NEXT_PUBLIC_YAPE ?? "").replace(/\D/g, "");

/** Datos de la cuenta para transferencias, tal como Erika los escriba. Vacío hasta entonces. */
export const CUENTA_TRANSFERENCIA = (process.env.NEXT_PUBLIC_CUENTA ?? "").trim();

export const NEGOCIO = {
  nombre: "Comercial Melissa",
  zona: "Sánchez Carrión, El Porvenir, Trujillo",
} as const;
