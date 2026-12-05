"use client";

import Link from "next/link";
import { useRef, useState, useSyncExternalStore } from "react";
import { nombreProducto, obtenerProducto } from "@/data/muestras";
import { etiquetaTapilla } from "@/domain/docena";
import { fraseComposicion } from "@/domain/frases";
import {
  ENTREGAS,
  ETIQUETA_ENTREGA,
  ETIQUETA_PAGO,
  type CampoPedido,
  type Entrega,
  type ErroresPedido,
  type Pago,
} from "@/domain/pedido";
import { formatearSoles, subtotalLinea, totalPedido } from "@/domain/precios";
import {
  agregarAlCarrito,
  cambiarCantidad,
  quitarDelCarrito,
  useCarrito,
  vaciarCarrito,
  type LineaCarrito,
} from "@/lib/carrito";
import { CUENTA_TRANSFERENCIA, YAPE_NUMERO } from "@/lib/config";
import { IconoAviso, IconoMas, IconoMenos } from "./Iconos";
import { ImagenProducto } from "./ImagenProducto";

type Confirmado = { codigo: string; pago: Pago; entrega: Entrega; telefono: string };

/** Pagos que ya se pueden usar. La tarjeta (Culqi) se activa cuando existan las llaves. */
const PAGOS_ACTIVOS: readonly { id: Pago; nota: string; activo: boolean }[] = [
  { id: "yape", nota: "Yapeas y nos avisas", activo: true },
  { id: "transferencia", nota: "Desde tu banco", activo: true },
  { id: "tarjeta", nota: "Muy pronto", activo: false },
];

const ORDEN_CAMPOS: CampoPedido[] = ["nombre", "telefono", "entrega", "direccion", "pago"];

export function PedidoCliente() {
  const lineas = useCarrito();
  const listo = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [anuncio, setAnuncio] = useState("");
  const foco = useRef<HTMLDivElement>(null);

  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [entrega, setEntrega] = useState<Entrega>("recojo");
  const [direccion, setDireccion] = useState("");
  const [pago, setPago] = useState<Pago>("yape");
  const [errores, setErrores] = useState<ErroresPedido>({});
  const [fallo, setFallo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [confirmado, setConfirmado] = useState<Confirmado | null>(null);
  const titulo = useRef<HTMLHeadingElement>(null);

  function quitar(ids: string[], nombreProd: string) {
    ids.forEach(quitarDelCarrito);
    setAnuncio(`${nombreProd} quitado del pedido.`);
    // el botón pulsado desaparece: el foco pasa al resumen para no perderse
    setTimeout(() => foco.current?.focus(), 0);
  }

  async function confirmar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    setEnviando(true);
    setFallo("");
    try {
      const res = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // solo qué se pidió: los precios los calcula el servidor
        body: JSON.stringify({
          nombre,
          telefono,
          entrega,
          direccion: entrega === "envio" ? direccion : undefined,
          pago,
          lineas: lineas.map(({ slug, cantidad, composicion, tapilla }) => ({
            slug,
            cantidad,
            composicion,
            tapilla,
          })),
        }),
      });
      const datos = await res.json().catch(() => ({}));
      if (res.status === 422 && datos.errores) {
        setErrores(datos.errores);
        const primero = ORDEN_CAMPOS.find((c) => datos.errores[c]);
        if (primero) document.getElementById(`campo-${primero}`)?.focus();
        else if (datos.errores.lineas) setFallo(datos.errores.lineas);
        return;
      }
      if (!res.ok) {
        setFallo(datos.error ?? "No pudimos enviar tu pedido. Inténtalo otra vez.");
        return;
      }
      setErrores({});
      setConfirmado({ codigo: datos.codigo, pago: datos.pago, entrega: datos.entrega, telefono });
      vaciarCarrito();
      setTimeout(() => titulo.current?.focus(), 0);
    } catch {
      setFallo("No hay conexión. Revisa tu internet e inténtalo otra vez.");
    } finally {
      setEnviando(false);
    }
  }

  const estado = (
    <p role="status" className="sr-only">
      {anuncio}
    </p>
  );

  if (confirmado) {
    return <Confirmacion datos={confirmado} refTitulo={titulo} />;
  }

  // El servidor no conoce el carrito: hasta hidratar se reserva el espacio, sin mostrar "vacío" de más.
  if (!listo) return <div aria-hidden="true" className="min-h-[220px]" />;

  if (lineas.length === 0) {
    return (
      <>
        {estado}
        <div
          ref={foco}
          tabIndex={-1}
          className="rounded-[22px] border border-dashed border-linea p-8 text-center outline-none"
        >
          <p className="font-display text-2xl">Tu pedido está vacío</p>
          <p className="mt-1 text-sm text-suave">Elige un producto del catálogo para empezar.</p>
          <Link href="/catalogo" className="btn btn-vino mt-5">
            Ver catálogo
          </Link>
        </div>
      </>
    );
  }

  const items = lineas.flatMap((l) => {
    const p = obtenerProducto(l.slug);
    return p ? [{ l, p }] : [];
  });
  const total = totalPedido(items.map(({ l, p }) => subtotalLinea(p.precioCentimos, l.cantidad)));

  // Las docenas armadas iguales (mismo producto, tapilla y composición) se agrupan para mostrarlas.
  const grupos: { clave: string; p: (typeof items)[number]["p"]; lineas: LineaCarrito[] }[] = [];
  for (const { l, p } of items) {
    const clave = l.composicion
      ? `${l.slug}|${l.tapilla ?? ""}|${JSON.stringify(Object.entries(l.composicion).sort())}`
      : l.id;
    const existente = grupos.find((g) => g.clave === clave);
    if (existente) existente.lineas.push(l);
    else grupos.push({ clave, p, lineas: [l] });
  }

  return (
    <div className="flex flex-col gap-4">
      {estado}
      <ul role="list" className="flex flex-col gap-3">
        {grupos.map(({ clave, p, lineas: ls }) => {
          const nombreProd = nombreProducto(p);
          const l = ls[0];
          const esDocena = !!l.composicion && !!p.eje;
          // cada docena es su propia línea en el carrito; aquí las iguales se muestran juntas
          const n = esDocena ? ls.length : l.cantidad;
          const palabra = esDocena
            ? n === 1 ? "docena" : "docenas"
            : p.unidadVenta === "plancha"
              ? n === 1 ? "plancha" : "planchas"
              : n === 1 ? "unidad" : "unidades";
          const singular = esDocena ? "docena" : p.unidadVenta === "plancha" ? "plancha" : "unidad";
          const detalle =
            esDocena && l.composicion && p.eje
              ? `${n === 1 ? "1 docena" : `${n} docenas, cada una`}: ${fraseComposicion(l.composicion, p.eje, { conTotal: p.eje === "talla" })}${
                  l.tapilla ? ` · tapilla ${etiquetaTapilla(l.tapilla)}` : ""
                }`
              : null;

          function menos() {
            if (esDocena) {
              if (n === 1) return quitar(ls.map((x) => x.id), nombreProd);
              quitarDelCarrito(ls[n - 1].id);
            } else {
              cambiarCantidad(l.id, -1);
            }
            setAnuncio(`${n - 1} ${palabra} de ${nombreProd}.`);
          }
          function mas() {
            if (esDocena) {
              agregarAlCarrito({ slug: l.slug, cantidad: 1, composicion: l.composicion, tapilla: l.tapilla });
            } else {
              cambiarCantidad(l.id, 1);
            }
            setAnuncio(`${n + 1} ${palabra} de ${nombreProd}.`);
          }

          return (
            <li key={clave} className="tarjeta flex gap-3 p-3">
              <ImagenProducto
                src={p.fotoUrl}
                alt={nombreProd}
                categoria={p.categoria}
                glifo={52}
                decorativa
                sizes="72px"
                className="h-[72px] w-[72px] flex-none rounded-2xl"
              />
              <div className="min-w-0 flex-1">
                <p className="break-words font-display text-xl leading-tight">{nombreProd}</p>
                {detalle && <p className="mt-0.5 text-[13px] text-suave">{detalle}</p>}
                <p className="mt-1 text-sm font-bold">
                  {formatearSoles(subtotalLinea(p.precioCentimos, n))}
                </p>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2" role="group" aria-label={`Cantidad de ${nombreProd}`}>
                    <button
                      type="button"
                      className="contador-btn"
                      onClick={menos}
                      aria-label={
                        esDocena && n === 1
                          ? `Quitar ${nombreProd} del pedido`
                          : `Una ${singular} menos de ${nombreProd}`
                      }
                      aria-disabled={!esDocena && n === 1}
                    >
                      <IconoMenos />
                    </button>
                    <div className="min-w-14 text-center leading-none">
                      <div className="font-display text-[26px] tabular-nums">{n}</div>
                      <div className="mt-0.5 text-[12.5px] text-suave">{palabra}</div>
                    </div>
                    <button
                      type="button"
                      className="contador-btn mas"
                      onClick={mas}
                      aria-label={`Una ${singular} más de ${nombreProd}`}
                    >
                      <IconoMas />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => quitar(ls.map((x) => x.id), nombreProd)}
                    className="min-h-11 px-2 text-sm font-semibold text-vino underline-offset-4 hover:underline"
                    aria-label={`Quitar ${nombreProd} del pedido`}
                  >
                    Quitar
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <div
        ref={foco}
        tabIndex={-1}
        className="flex items-baseline justify-between rounded-[22px] bg-ilustracion px-5 py-4 outline-none"
      >
        <span className="text-sm font-semibold text-suave">Total</span>
        <span className="font-display text-3xl">{formatearSoles(total, "[S/ total]")}</span>
      </div>

      <form onSubmit={confirmar} noValidate className="mt-4 flex flex-col gap-6">
        <section aria-labelledby="h-datos" className="flex flex-col gap-4">
          <h2 id="h-datos" className="text-3xl">
            Tus datos
          </h2>
          <Campo id="nombre" etiqueta="Tu nombre" error={errores.nombre}>
            <input
              id="campo-nombre"
              name="nombre"
              autoComplete="name"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={80}
              aria-invalid={!!errores.nombre}
              aria-describedby={errores.nombre ? "error-nombre" : undefined}
              className="caja"
            />
          </Campo>
          <Campo id="telefono" etiqueta="Tu celular" error={errores.telefono}>
            <input
              id="campo-telefono"
              name="telefono"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              placeholder="987 654 321"
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              maxLength={20}
              aria-invalid={!!errores.telefono}
              aria-describedby={errores.telefono ? "error-telefono" : undefined}
              className="caja"
            />
          </Campo>
        </section>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 font-display text-3xl">¿Cómo lo recibes?</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {ENTREGAS.map((id) => (
              <Opcion
                key={id}
                name="entrega"
                value={id}
                marcada={entrega === id}
                onElegir={() => setEntrega(id)}
                titulo={ETIQUETA_ENTREGA[id]}
                nota={id === "recojo" ? "Sin costo, en nuestra tienda" : "Te contactamos para coordinar"}
              />
            ))}
          </div>
          {entrega === "envio" && (
            <Campo id="direccion" etiqueta="Dirección de envío" error={errores.direccion}>
              <input
                id="campo-direccion"
                name="direccion"
                autoComplete="street-address"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                maxLength={160}
                aria-invalid={!!errores.direccion}
                aria-describedby={errores.direccion ? "error-direccion" : undefined}
                className="caja"
              />
            </Campo>
          )}
        </fieldset>

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 font-display text-3xl">¿Cómo pagas?</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {PAGOS_ACTIVOS.map((p) => (
              <Opcion
                key={p.id}
                name="pago"
                value={p.id}
                marcada={pago === p.id}
                onElegir={() => setPago(p.id)}
                titulo={ETIQUETA_PAGO[p.id]}
                nota={p.nota}
                deshabilitada={!p.activo}
              />
            ))}
          </div>
          {errores.pago && (
            <p id="error-pago" className="flex items-start gap-1.5 text-sm font-semibold text-error">
              <IconoAviso className="mt-0.5 flex-none" />
              {errores.pago}
            </p>
          )}
        </fieldset>

        {(fallo || errores.lineas) && (
          <p role="alert" className="flex items-start gap-2 rounded-2xl bg-error-fondo px-4 py-3 text-sm font-semibold text-error">
            <IconoAviso className="mt-0.5 flex-none" />
            {fallo || errores.lineas}
          </p>
        )}

        <div>
          {/* el total se repite aquí: se ve cuánto es justo antes de confirmar */}
          <div className="mb-3 flex items-baseline justify-between px-1">
            <span className="text-sm font-semibold text-suave">Total a pagar</span>
            <span className="font-display text-[28px] leading-none">{formatearSoles(total, "[S/ total]")}</span>
          </div>
          <button
            type="submit"
            aria-disabled={enviando}
            className="btn btn-vino btn-lg w-full"
          >
            {enviando ? "Enviando tu pedido…" : "Confirmar pedido"}
          </button>
          <p className="mt-2 text-center text-sm text-suave">
            Aún no pagas nada aquí: después de confirmar te decimos cómo pagar.
          </p>
        </div>
      </form>
    </div>
  );
}

function Campo({
  id,
  etiqueta,
  error,
  children,
}: {
  id: string;
  etiqueta: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={`campo-${id}`} className="mb-1.5 block text-sm font-semibold">
        {etiqueta}
      </label>
      {children}
      {error && (
        <p id={`error-${id}`} className="mt-1.5 flex items-start gap-1.5 text-sm font-semibold text-error">
          <IconoAviso className="mt-0.5 flex-none" />
          {error}
        </p>
      )}
    </div>
  );
}

function Opcion({
  name,
  value,
  marcada,
  onElegir,
  titulo,
  nota,
  deshabilitada,
}: {
  name: string;
  value: string;
  marcada: boolean;
  onElegir: () => void;
  titulo: string;
  nota: string;
  deshabilitada?: boolean;
}) {
  return (
    <label
      className={`flex min-h-[60px] cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-4 py-2.5 transition-[transform,background-color,border-color] duration-150 active:scale-[0.98] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-vino ${
        deshabilitada
          ? "cursor-not-allowed border-linea bg-transparent opacity-60"
          : marcada
            ? "border-vino bg-vino-10"
            : "border-linea bg-tarjeta"
      }`}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={marcada}
        disabled={deshabilitada}
        onChange={onElegir}
        className="size-5 flex-none accent-[var(--color-vino)]"
      />
      <span>
        <span className="block font-bold">{titulo}</span>
        <span className="block text-[13px] text-suave">{nota}</span>
      </span>
    </label>
  );
}

function Confirmacion({
  datos,
  refTitulo,
}: {
  datos: Confirmado;
  refTitulo: React.RefObject<HTMLHeadingElement | null>;
}) {
  const yape = YAPE_NUMERO
    ? `${YAPE_NUMERO.slice(0, 3)} ${YAPE_NUMERO.slice(3, 6)} ${YAPE_NUMERO.slice(6)}`
    : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-[22px] bg-ilustracion p-6">
        <h2 ref={refTitulo} tabIndex={-1} className="text-3xl outline-none">
          ¡Recibimos tu pedido!
        </h2>
        <p className="mt-3 text-sm text-suave">Tu código de pedido</p>
        <p className="whitespace-nowrap font-display text-[40px] tracking-wide sm:text-5xl">{datos.codigo}</p>
        <p className="mt-2 text-sm text-suave">Guárdalo: lo necesitas para recoger o consultar.</p>
      </div>

      <section aria-labelledby="h-pasos" className="tarjeta p-5">
        <h3 id="h-pasos" className="text-2xl">
          Lo que sigue
        </h3>
        <ol className="mt-3 flex list-decimal flex-col gap-2 pl-5 text-[15px]">
          {datos.pago === "yape" && (
            <li>
              {yape
                ? `Yapea el total al ${yape} y avísanos con tu código.`
                : "Te diremos al número que dejaste a dónde yapear el total."}
            </li>
          )}
          {datos.pago === "transferencia" && (
            <li>
              {CUENTA_TRANSFERENCIA
                ? `Transfiere el total a: ${CUENTA_TRANSFERENCIA}. Avísanos con tu código.`
                : "Te diremos al número que dejaste los datos de la cuenta."}
            </li>
          )}
          {datos.pago === "tarjeta" && <li>Te contactaremos para coordinar el pago.</li>}
          <li>Preparamos tu pedido cuando confirmemos el pago.</li>
          <li>
            {datos.entrega === "recojo"
              ? "Te avisamos cuando esté listo para recoger en tienda."
              : "Te contactamos para coordinar el envío."}
          </li>
        </ol>
        <p className="mt-4 text-sm text-suave">
          Escribiremos o llamaremos al {datos.telefono.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}.
        </p>
      </section>

      <Link href="/catalogo" className="btn btn-borde self-start">
        Seguir comprando
      </Link>
    </div>
  );
}
