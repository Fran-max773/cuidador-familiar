"use client";
import { useEffect } from "react";
import { fechaLocal } from "@/lib/utils";

// Si la app se queda abierta de un día para otro (pestaña o app instalada) y se vuelve a ella,
// recarga la MISMA página para que las listas del día (tareas, tomas) se calculen con la fecha nueva.
// Se compara con el día en que se cargó ESTA página (en memoria), no con un marcador compartido en
// localStorage: otra pestaña lo habría actualizado y esta se quedaría con la fecha de ayer.
// No cambia de ruta: así no se pierde el enlace de entrada (?tab=, UTM) ni se saca de /emergencias.
export function VolverAHoyNuevoDia() {
  useEffect(() => {
    const diaDeCarga = fechaLocal();
    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      if (fechaLocal() !== diaDeCarga) window.location.reload();
    };
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, []);
  return null;
}
