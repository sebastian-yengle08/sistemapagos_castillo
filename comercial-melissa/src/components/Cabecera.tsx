import { ContadorCarrito } from "./ContadorCarrito";
import { EnlaceNav } from "./EnlaceNav";
import { Logo } from "./Logo";

/**
 * Celular: logo y bolsa. Escritorio: barra tipo píldora con los tres destinos.
 * No hay barra lateral en ninguna pantalla.
 */
export function Cabecera() {
  return (
    <header className="px-5 pt-4 md:sticky md:top-3 md:z-40 md:pt-5">
      {/* Escritorio: barra de vidrio que acompaña al bajar. Sin soporte de desenfoque, queda opaca. */}
      <div className="mx-auto flex max-w-[1180px] items-center justify-between gap-3 md:rounded-full md:border md:border-white/70 md:bg-fondo/70 md:py-2 md:pl-3.5 md:pr-2.5 md:shadow-[inset_0_1px_0_rgb(255_255_255/0.8),0_14px_34px_-18px_rgb(31_27_22/0.4)] md:backdrop-blur-xl md:backdrop-saturate-150 md:supports-[not(backdrop-filter:blur(1px))]:bg-fondo">
        <Logo />
        <nav aria-label="Principal" className="hidden gap-1 text-[14.5px] font-semibold md:flex">
          <EnlaceNav href="/catalogo">Catálogo</EnlaceNav>
          <EnlaceNav href="/catalogo?cat=tacos" coincide="/catalogo?cat=tacos">
            Armar docena
          </EnlaceNav>
          <EnlaceNav href="/#como-comprar">Cómo comprar</EnlaceNav>
        </nav>
        <ContadorCarrito />
      </div>
    </header>
  );
}
