"use client";
// Toda la medicación, también la que ya terminó (1-ene-2027), para marcar los cambios en /mediciones.
// useMedicacion solo trae 60 días en grupo (es para Hoy); aquí hace falta todo el historial.
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { getSesion } from "./useGrupo";
import { fromDb } from "./useMedicacion";
import type { Medicacion } from "@/types";

const leerLocal = (): Medicacion[] => {
  try {
    const v = JSON.parse(localStorage.getItem("cf_medicaciones") ?? "[]");
    // Medicamentos antiguos o de una copia pueden no traer algún campo: que no se caiga la página
    return Array.isArray(v) ? v.map((m) => ({ ...m, nombre: m.nombre ?? "", dosis: m.dosis ?? "", horas: m.horas ?? [], completadasEn: m.completadasEn ?? [] })) : [];
  }
  catch { return []; }
};

export function useMedicacionTodas() {
  const [meds, setMeds] = useState<Medicacion[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    const sesion = getSesion();
    if (!sesion) { setMeds(leerLocal()); return; }
    let vivo = true;
    supabase.from("medicaciones").select("*").eq("grupo_id", sesion.grupoId).then(({ data, error: e }) => {
      if (!vivo) return;
      if (e) { setError(true); return; }
      setMeds((data ?? []).map(fromDb));
    });
    return () => { vivo = false; };
  }, []);

  /**
   * Pone el último día de una pauta (para separar dos dosis apuntadas a la vez). Solo cambia fecha_fin:
   * las tomas no se tocan. Devuelve true si se guardó.
   */
  const terminarEl = async (id: string, fechaFin: string): Promise<boolean> => {
    const sesion = getSesion();
    if (!sesion) {
      // Se relee lo guardado justo antes (otra pestaña pudo marcar tomas mientras tanto)
      const nuevas = leerLocal().map((m) => (m.id === id ? { ...m, fechaFin } : m));
      localStorage.setItem("cf_medicaciones", JSON.stringify(nuevas));
      setMeds(nuevas);
      return true;
    }
    const { error: e } = await supabase.from("medicaciones").update({ fecha_fin: fechaFin })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
    if (e) { console.error("Error al terminar la pauta:", e); return false; }
    setMeds((p) => p.map((m) => (m.id === id ? { ...m, fechaFin } : m)));
    return true;
  };

  return { meds, error, terminarEl };
}
