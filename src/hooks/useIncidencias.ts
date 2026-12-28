"use client";
import { useState, useEffect, useId } from "react";
import { useLocalStorage } from "./useLocalStorage";
import { supabase } from "@/lib/supabase";
import { getSesion } from "./useGrupo";
import { ordenarIncidencias } from "@/lib/incidencias";
import type { Incidencia } from "@/types";

// Diario de incidencias (tanda 3, 28-dic-2026). En grupo se comparte con toda la familia
// (es para que los hermanos lo vean); sin grupo, en este dispositivo (cf_incidencias).

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromDb(r: any): Incidencia {
  return {
    id: r.id, fecha: r.fecha, hora: r.hora ?? "", tipo: r.tipo,
    texto: r.texto ?? "", apuntadaPor: r.apuntada_por ?? "",
  };
}

export type DatosIncidencia = Omit<Incidencia, "id" | "apuntadaPor">;

const ERROR_GUARDAR = "No se ha podido guardar en el grupo. Comprueba la conexión e inténtalo otra vez.";

export function useIncidencias() {
  // Nombre de canal único por instancia: el hook se monta en Hoy y en el Historial
  const instanceId = useId();
  const [sesion, setSesion] = useState(getSesion);
  const [local, setLocal] = useLocalStorage<Incidencia[]>("cf_incidencias", []);
  const [remoto, setRemoto] = useState<Incidencia[]>([]);
  const [error, setError] = useState("");

  useEffect(() => { setSesion(getSesion()); }, []);

  useEffect(() => {
    if (!sesion) return;
    const cargar = async () => {
      const { data, error: e } = await supabase.from("incidencias").select("*")
        .eq("grupo_id", sesion.grupoId).order("fecha", { ascending: false }).limit(5000);
      if (e) { console.error("Error al cargar el diario:", e); setError("No se ha podido cargar el diario del grupo."); return; }
      setError("");
      setRemoto((data ?? []).map(fromDb));
    };
    cargar();

    const channel = supabase
      .channel(`incidencias-${sesion.grupoId}-${instanceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "incidencias",
        filter: `grupo_id=eq.${sesion.grupoId}` },
        (payload) => {
          if (payload.eventType === "INSERT")
            setRemoto((p) => p.some((x) => x.id === payload.new.id) ? p : [...p, fromDb(payload.new)]);
          else if (payload.eventType === "UPDATE")
            setRemoto((p) => p.map((x) => x.id === payload.new.id ? fromDb(payload.new) : x));
        })
      // Supabase no entrega DELETE con filtro: se escucha sin filtro (solo trae el id)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "incidencias" },
        (payload) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const id = (payload.old as any)?.id;
          if (id) setRemoto((p) => p.filter((x) => x.id !== id));
        })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [sesion?.grupoId, instanceId]);

  const incidencias = ordenarIncidencias(sesion ? remoto : local);

  const agregar = async (d: DatosIncidencia) => {
    if (!sesion) {
      setLocal((prev) => [...prev, { ...d, id: crypto.randomUUID() }]);
      return true;
    }
    const { data, error: e } = await supabase.from("incidencias").insert({
      grupo_id: sesion.grupoId, fecha: d.fecha, hora: d.hora, tipo: d.tipo, texto: d.texto, apuntada_por: sesion.miNombre,
    }).select().single();
    if (e) { console.error("Error al apuntar en el diario:", e); setError(ERROR_GUARDAR); return false; }
    setError("");
    setRemoto((p) => p.some((x) => x.id === data.id) ? p : [...p, fromDb(data)]);
    return true;
  };

  const editar = async (id: string, d: DatosIncidencia) => {
    if (!sesion) {
      setLocal((prev) => prev.map((x) => x.id === id ? { ...x, ...d } : x));
      return true;
    }
    const antes = remoto.find((x) => x.id === id);
    setRemoto((p) => p.map((x) => x.id === id ? { ...x, ...d } : x));
    const { error: e } = await supabase.from("incidencias")
      .update({ fecha: d.fecha, hora: d.hora, tipo: d.tipo, texto: d.texto })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
    if (e) {
      console.error("Error al cambiar el diario:", e);
      if (antes) setRemoto((p) => p.map((x) => x.id === id ? antes : x));
      setError(ERROR_GUARDAR);
      return false;
    }
    setError("");
    return true;
  };

  const eliminar = async (id: string) => {
    if (!sesion) {
      setLocal((prev) => prev.filter((x) => x.id !== id));
      return;
    }
    const antes = remoto.find((x) => x.id === id);
    setRemoto((p) => p.filter((x) => x.id !== id));
    const { error: e } = await supabase.from("incidencias").delete().eq("id", id).eq("grupo_id", sesion.grupoId);
    if (e) {
      console.error("Error al borrar del diario:", e);
      // Vuelve a la lista: si no, parecía borrada y seguía en los otros móviles
      if (antes) setRemoto((p) => p.some((x) => x.id === id) ? p : [...p, antes]);
      setError("No se ha podido borrar en el grupo. Comprueba la conexión e inténtalo otra vez.");
    }
  };

  return { incidencias, agregar, editar, eliminar, error, sesion };
}
