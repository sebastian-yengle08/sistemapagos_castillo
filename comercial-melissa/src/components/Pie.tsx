import { NEGOCIO, urlWhatsApp } from "@/lib/config";

export function Pie() {
  const wa = urlWhatsApp();
  return (
    <footer className="border-t border-linea px-5 pb-[104px] pt-8 md:pb-10">
      <div className="mx-auto flex max-w-[1180px] flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
        <p className="font-display text-2xl">{NEGOCIO.nombre}</p>
        <p className="text-sm text-suave">Insumos para calzado · {NEGOCIO.zona}</p>
        {wa ? (
          <a href={wa} className="btn btn-borde">
            Escríbenos por WhatsApp
          </a>
        ) : null}
      </div>
    </footer>
  );
}
