"use client";
import { useState, useRef, useEffect } from "react";

// Borrado con "Deshacer": el elemento se oculta al momento y solo se borra de verdad
// pasados unos segundos. Si se pulsa Deshacer antes, no se borra nada.
// Si la página se cierra o se cambia de pantalla con un borrado pendiente, se borra en ese momento.
const ESPERA_MS = 10000;

export function useBorradoDiferido(eliminar: (id: string) => void | Promise<void>) {
  const [pendiente, setPendiente] = useState<{ id: string; texto: string } | null>(null);
  const pendienteRef = useRef(pendiente);
  pendienteRef.current = pendiente;
  const eliminarRef = useRef(eliminar);
  eliminarRef.current = eliminar;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ejecutarPendiente = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pendienteRef.current;
    pendienteRef.current = null;
    if (p) eliminarRef.current(p.id);
  };

  const borrar = (id: string, texto: string) => {
    ejecutarPendiente(); // si había otro esperando, ese se borra ya
    const nuevo = { id, texto };
    pendienteRef.current = nuevo;
    setPendiente(nuevo);
    timer.current = setTimeout(() => { ejecutarPendiente(); setPendiente(null); }, ESPERA_MS);
  };

  const deshacer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pendienteRef.current = null;
    setPendiente(null);
  };

  useEffect(() => {
    // En móvil, al pasar la app a segundo plano o cerrarla no siempre se dispara pagehide: se vigila también
    // visibilitychange. Tras borrar se limpia el aviso para que no quede un "Deshacer" que ya no deshace.
    const alSalir = () => { if (pendienteRef.current) { ejecutarPendiente(); setPendiente(null); } };
    const alOcultar = () => { if (document.visibilityState === "hidden") alSalir(); };
    window.addEventListener("pagehide", alSalir);
    document.addEventListener("visibilitychange", alOcultar);
    return () => {
      window.removeEventListener("pagehide", alSalir);
      document.removeEventListener("visibilitychange", alOcultar);
      ejecutarPendiente();
    };
  }, []);

  return { idOculto: pendiente?.id ?? null, aviso: pendiente?.texto ?? null, borrar, deshacer };
}
