import Link from "next/link";

/** Logo provisional "CM": el definitivo lo entrega Erika. */
export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="Comercial Melissa, ir al inicio">
      <span
        aria-hidden="true"
        className="flex h-10 w-10 items-center justify-center rounded-xl bg-vino font-display text-xl text-white"
      >
        CM
      </span>
      <span className="font-display text-[22px] leading-none tracking-tight">
        Comercial
        <br />
        Melissa
      </span>
    </Link>
  );
}
