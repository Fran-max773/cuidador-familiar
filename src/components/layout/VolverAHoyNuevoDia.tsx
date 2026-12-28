"use client";
import { useEffect } from "react";
import { fechaLocal } from "@/lib/utils";

// Si la app se abre (o se vuelve a ella) en un día distinto al de la última vez,
// recarga en la página Hoy: así no se queda en una pantalla intermedia de ayer
// y las listas del día (tareas, tomas) se calculan con la fecha nueva.
const CLAVE = "cf_ultimo_dia_abierta";

export function VolverAHoyNuevoDia() {
  useEffect(() => {
    // alCargar: la página se acaba de cargar (sus fechas ya son de hoy) → solo hace falta ir a Hoy si está en otra.
    // Al volver a una pestaña o app que quedó abierta → recargar siempre, aunque ya esté en Hoy.
    const comprobar = (alCargar: boolean) => {
      const hoy = fechaLocal();
      const ultimo = localStorage.getItem(CLAVE);
      localStorage.setItem(CLAVE, hoy);
      if (!ultimo || ultimo === hoy) return;
      if (!alCargar || window.location.pathname !== "/") window.location.replace("/");
    };
    comprobar(true);
    const alVolver = () => { if (document.visibilityState === "visible") comprobar(false); };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, []);
  return null;
}
