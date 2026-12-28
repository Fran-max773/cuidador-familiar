"use client";
import { useEffect, useRef, useState } from "react";

// Aviso de una sola vez (28-dic-2026): el SOS pasó de abajo a la derecha a la barra naranja.
// Solo para quien ya usaba la app (tiene algo guardado); a quien llega nuevo no se le enseña.
const CLAVE = "cf_aviso_sos_arriba";
const CLAVES_USO = ["cf_tareas", "cf_medicaciones", "cf_citas", "cf_perfil", "cf_grupo_sesion", "cf_incidencias", "cf_mediciones",
  "cf_tareas_repetidas", "cf_bienestar", "cf_preguntas_medico"];

// Los hooks pueden haber guardado ya una lista vacía al cargar: eso no cuenta como uso
function teniaDatos(): boolean {
  return CLAVES_USO.some((k) => {
    const v = localStorage.getItem(k);
    return v !== null && v !== "[]" && v !== "{}" && v !== "null" && v !== "";
  });
}

function marcarVisto() {
  try { localStorage.setItem(CLAVE, "visto"); } catch { /* solo no se recuerda */ }
}

export function AvisoSosArriba() {
  const [ver, setVer] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const cerrar = () => { setVer(false); marcarVisto(); };

  useEffect(() => {
    try {
      if (localStorage.getItem(CLAVE)) return;
      if (teniaDatos()) setVer(true);
      else localStorage.setItem(CLAVE, "nuevo"); // usuario nuevo: nunca lo verá
    } catch { /* localStorage bloqueado: sin aviso */ }
  }, []);

  // Al tocar fuera también se cierra: tapa un poco la primera tarjeta y no debe estorbar
  useEffect(() => {
    if (!ver) return;
    const fuera = (e: PointerEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) { setVer(false); marcarVisto(); }
    };
    document.addEventListener("pointerdown", fuera);
    return () => document.removeEventListener("pointerdown", fuera);
  }, [ver]);

  if (!ver) return null;

  return (
    <div ref={caja} role="status" onClick={cerrar} className="absolute right-2 top-full mt-2 z-50 w-[230px] max-w-[calc(100vw-1rem)] print:hidden">
      {/* Pico que apunta al botón SOS */}
      <span aria-hidden className="absolute -top-2 right-7 w-4 h-4 rotate-45 bg-white border-l-2 border-t-2 border-red-600" />
      <div className="relative bg-white border-2 border-red-600 rounded-2xl shadow-lg p-3 space-y-2">
        <p className="text-base font-semibold text-gray-900 leading-snug">
          El botón SOS ahora está aquí arriba.
        </p>
        <button onClick={cerrar}
          className="w-full min-h-[44px] rounded-xl bg-red-600 text-white font-semibold focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-red-300">
          Entendido
        </button>
      </div>
    </div>
  );
}
