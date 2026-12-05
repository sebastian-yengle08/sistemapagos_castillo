"use client";

import { useEffect, useRef } from "react";
import {
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderer,
} from "three";

export type CapaAprox = { id: string; relleno: string };

/**
 * Las capas del zapato en 3D. Es decoración: la elección real se hace con los botones
 * de la página, así que el lienzo es aria-hidden. Cuida el equipo del visitante:
 * - dibuja solo cuando está a la vista y la pestaña está abierta,
 * - limita la densidad de píxeles,
 * - con "reducir movimiento" dibuja una imagen fija,
 * - si el equipo no soporta WebGL avisa con `alFallar` y la página muestra el dibujo plano.
 */

type Pieza = { id: string; y: number; malla: Mesh };

// Medidas en unidades de la escena (alto en Y). Mismas capas y orden que el dibujo plano.
const PIEZAS: Record<string, { y: number; geo: () => BoxGeometry | CylinderGeometry; x?: number; z?: number }> = {
  falsa: { y: 1.55, geo: () => new BoxGeometry(2.3, 0.14, 2.3) },
  microporoso: { y: 0.85, geo: () => new BoxGeometry(2.3, 0.24, 2.3) },
  carton: { y: 0.2, geo: () => new BoxGeometry(2.3, 0.12, 2.3) },
  taco: { y: -0.75, x: -0.8, z: 0.7, geo: () => new BoxGeometry(0.7, 0.8, 0.7) },
  pegamento: { y: -0.7, x: 0.85, z: 0.7, geo: () => new CylinderGeometry(0.28, 0.3, 0.9, 20) },
};

export default function ZapatoEnCapas3D({
  capas,
  actual,
  alFallar,
  alListo,
}: {
  capas: readonly CapaAprox[];
  actual: string;
  alFallar: () => void;
  /** avisa cuando ya pintó el primer cuadro: ahí la página puede ocultar el dibujo plano */
  alListo: () => void;
}) {
  const contenedor = useRef<HTMLDivElement>(null);
  const actualRef = useRef(actual);
  const refrescar = useRef<() => void>(() => {});

  useEffect(() => {
    actualRef.current = actual;
    refrescar.current();
  }, [actual]);

  useEffect(() => {
    const el = contenedor.current;
    if (!el) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      alFallar();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
    el.appendChild(renderer.domElement);

    const escena = new Scene();
    const camara = new PerspectiveCamera(32, 1, 0.1, 50);
    camara.position.set(5.2, 4.6, 5.8);
    camara.lookAt(0, 0.35, 0);

    escena.add(new AmbientLight(0xffffff, 1.15));
    const sol = new DirectionalLight(0xffffff, 2.1);
    sol.position.set(4, 7, 3);
    escena.add(sol);

    const grupo = new Group();
    escena.add(grupo);

    const piezas: Pieza[] = [];
    const materiales: MeshStandardMaterial[] = [];
    const geometrias: (BoxGeometry | CylinderGeometry)[] = [];
    for (const c of capas) {
      const def = PIEZAS[c.id];
      if (!def) continue;
      const geo = def.geo();
      const mat = new MeshStandardMaterial({ color: new Color(c.relleno), roughness: 0.65, metalness: 0.02, transparent: true });
      const malla = new Mesh(geo, mat);
      malla.position.set(def.x ?? 0, def.y, def.z ?? 0);
      grupo.add(malla);
      piezas.push({ id: c.id, y: def.y, malla });
      materiales.push(mat);
      geometrias.push(geo);
    }

    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let giro = reducir ? 0.5 : 0;
    let visible = true;
    let marco = 0;
    const t0 = performance.now();

    function pintar(ahora: number) {
      const sel = actualRef.current;
      for (const p of piezas) {
        const on = p.id === sel;
        const m = p.malla.material as MeshStandardMaterial;
        // suaviza el cambio de capa: sube un poco y las demás se apagan
        const objetivoY = p.y + (on ? 0.22 : 0);
        p.malla.position.y += (objetivoY - p.malla.position.y) * (reducir ? 1 : 0.14);
        m.opacity += ((on ? 1 : 0.38) - m.opacity) * (reducir ? 1 : 0.14);
      }
      if (!reducir) giro = 0.5 + Math.sin((ahora - t0) / 2600) * 0.32;
      grupo.rotation.y = giro;
      renderer.render(escena, camara);
    }

    function bucle(ahora: number) {
      marco = 0;
      pintar(ahora);
      if (visible && !document.hidden && !reducir) marco = requestAnimationFrame(bucle);
    }

    function arrancar() {
      if (marco === 0) marco = requestAnimationFrame(bucle);
    }
    refrescar.current = arrancar;

    function ajustar() {
      const w = el!.clientWidth || 1;
      const h = el!.clientHeight || 1;
      renderer.setSize(w, h, false);
      camara.aspect = w / h;
      // en pantallas angostas se aleja un poco para que quepa todo el zapato
      camara.position.setLength(w < 300 ? 10.6 : 9.2);
      camara.lookAt(0, 0.35, 0);
      camara.updateProjectionMatrix();
      arrancar();
    }

    const observadorTamano = new ResizeObserver(ajustar);
    observadorTamano.observe(el);
    const observadorVista = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) arrancar();
    });
    observadorVista.observe(el);
    const alCambiarPestana = () => {
      if (!document.hidden) arrancar();
    };
    document.addEventListener("visibilitychange", alCambiarPestana);

    // si el sistema pierde el contexto gráfico, se vuelve al dibujo plano
    const alPerder = (e: Event) => {
      e.preventDefault();
      alFallar();
    };
    renderer.domElement.addEventListener("webglcontextlost", alPerder);

    ajustar();
    // el primer cuadro se dibuja en el siguiente ciclo: recién ahí se avisa
    const idListo = requestAnimationFrame(() => requestAnimationFrame(alListo));

    return () => {
      cancelAnimationFrame(idListo);
      cancelAnimationFrame(marco);
      observadorTamano.disconnect();
      observadorVista.disconnect();
      document.removeEventListener("visibilitychange", alCambiarPestana);
      renderer.domElement.removeEventListener("webglcontextlost", alPerder);
      geometrias.forEach((g) => g.dispose());
      materiales.forEach((m) => m.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      refrescar.current = () => {};
    };
    // la escena se arma una sola vez; los cambios de capa entran por actualRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={contenedor} className="h-full w-full" />;
}
