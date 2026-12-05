import type { Metadata } from "next";
import { Cabecera } from "@/components/Cabecera";
import { NavInferior } from "@/components/NavInferior";
import { PedidoCliente } from "@/components/PedidoCliente";

export const metadata: Metadata = { title: "Mi pedido · Comercial Melissa" };

export default function PaginaPedido() {
  return (
    <>
      <Cabecera />
      <main id="contenido" className="mx-auto max-w-[720px] px-5 pb-32 pt-6">
        <p className="etiqueta text-vino">Revisa y envía</p>
        <h1 className="mb-5 mt-1.5 text-4xl md:text-5xl">Mi pedido</h1>
        <PedidoCliente />
      </main>
      <NavInferior />
    </>
  );
}
