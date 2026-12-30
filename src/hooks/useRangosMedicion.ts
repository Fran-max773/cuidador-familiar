"use client";
// Cifras de referencia de las mediciones, por persona, guardadas SOLO en este móvil (decisión de Fran, 30-dic-2026).
// Un único almacén para toda la página (useSyncExternalStore): antes cada fila leía localStorage y ponía
// sus propias escuchas (revisión de código: cientos en el Historial).
import { useCallback, useSyncExternalStore } from "react";
import { CLAVE_RANGOS, type ConjuntoRangos, type RangosPersona } from "@/lib/avisosMedicion";

export const EVENTO_RANGOS = "cf-rangos-medicion";
const VACIO: ConjuntoRangos = {};

export function leerRangos(): ConjuntoRangos {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE_RANGOS) ?? "null");
    return v && typeof v === "object" && !Array.isArray(v) ? (v as ConjuntoRangos) : {};
  } catch { return {}; }
}

let cache: ConjuntoRangos | null = null;
const oyentes = new Set<() => void>();
const avisar = () => { cache = null; oyentes.forEach((f) => f()); };

function suscribir(f: () => void) {
  if (oyentes.size === 0 && typeof window !== "undefined") {
    window.addEventListener(EVENTO_RANGOS, avisar);
    window.addEventListener("storage", alStorage);
  }
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
    if (oyentes.size === 0) { window.removeEventListener(EVENTO_RANGOS, avisar); window.removeEventListener("storage", alStorage); }
  };
}
// key null = localStorage.clear() en otra pestaña
function alStorage(e: StorageEvent) { if (e.key === null || e.key === CLAVE_RANGOS) avisar(); }
const foto = () => (cache ??= leerRangos());
const fotoServidor = () => VACIO;

export function useRangosMedicion() {
  const rangos = useSyncExternalStore(suscribir, foto, fotoServidor);
  // En el servidor (y en el primer render) no se conocen: así no se pintan marcas con las cifras equivocadas
  const cargado = useSyncExternalStore(suscribir, () => true, () => false);

  // Parte de lo guardado ahora mismo (no de la copia del render), para no pisar otro cambio
  const guardarPersona = useCallback((clave: string, valores: Partial<RangosPersona> | null) => {
    try {
      const actual = leerRangos();
      if (valores && Object.keys(valores).length) actual[clave] = valores;
      else delete actual[clave];
      localStorage.setItem(CLAVE_RANGOS, JSON.stringify(actual));
      window.dispatchEvent(new Event(EVENTO_RANGOS));
      return true;
    } catch { return false; }
  }, []);

  return { rangos, cargado, guardarPersona };
}
