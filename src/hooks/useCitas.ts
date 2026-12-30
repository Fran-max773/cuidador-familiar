"use client";
import { useState, useEffect, useId } from "react";
import { useLocalStorage } from "./useLocalStorage";
import { supabase } from "@/lib/supabase";
import { getSesion } from "./useGrupo";
import { avisarFalloGrupo } from "@/lib/grupoConfig";
import type { Cita } from "@/types";
import { fechaLocal } from "@/lib/utils";

// Fechas en hora local (toISOString() da la fecha UTC: de 0:00 a 1:00/2:00 sería el día anterior)
function hoyStr() { return fechaLocal(); }
function hace7dias() {
  const d = new Date(); d.setDate(d.getDate() - 7);
  return fechaLocal(d);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromDb(r: any): Cita {
  return {
    id: r.id, tipo: r.tipo, titulo: r.titulo,
    fecha: r.fecha, hora: r.hora,
    lugar: r.lugar ?? "", notas: r.notas ?? "",
    realizada: r.realizada ?? false,
    para: r.para ?? "",
  };
}

export function useCitas() {
  const instanceId = useId();
  const [sesion, setSesion] = useState(getSesion);
  const [citasLocal, setCitasLocal] = useLocalStorage<Cita[]>("cf_citas", []);
  const [citasRemoto, setCitasRemoto] = useState<Cita[]>([]);

  useEffect(() => { setSesion(getSesion()); }, []);

  useEffect(() => {
    if (!sesion) return;

    const cargar = async () => {
      const { data, error } = await supabase
        .from("citas").select("*").eq("grupo_id", sesion.grupoId)
        .gte("fecha", hace7dias())          // incluye últimos 7 días
        .order("fecha").order("hora");
      if (error) { avisarFalloGrupo(error); return; }
      setCitasRemoto((data ?? []).map(fromDb));
    };
    cargar();

    const channel = supabase
      .channel(`citas-${sesion.grupoId}-${instanceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "citas",
        filter: `grupo_id=eq.${sesion.grupoId}` },
        (payload) => {
          if (payload.eventType === "INSERT")
            setCitasRemoto((p) => p.some((c) => c.id === payload.new.id) ? p :
              [...p, fromDb(payload.new)].sort((a, b) =>
                `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`)));
          else if (payload.eventType === "UPDATE")
            setCitasRemoto((p) => p.map((c) => c.id === payload.new.id ? fromDb(payload.new) : c));
        })
      // Supabase no entrega DELETE con filtro: se escucha sin filtro (solo trae el id)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "citas" },
        (payload) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const id = (payload.old as any)?.id;
          if (id) setCitasRemoto((p) => p.filter((c) => c.id !== id));
        })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [sesion?.grupoId, instanceId]);

  // Mostrar: próximas + pasadas recientes no marcadas como realizadas
  const citas = sesion
    ? citasRemoto.filter((c) => c.fecha >= hoyStr() || !c.realizada)
    : [...citasLocal]
        .filter((c) => c.fecha >= hoyStr() || !c.realizada)
        .filter((c) => c.fecha >= hace7dias())
        .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`));

  const agregar = async (datos: Omit<Cita, "id">) => {
    if (!sesion) {
      setCitasLocal((prev) => [...prev, { ...datos, id: crypto.randomUUID(), realizada: false }]);
      return;
    }
    // «para» solo si no es de la persona cuidada: sin la columna en Supabase, lo de siempre sigue guardándose
    const { para, ...resto } = datos;
    const { data, error } = await supabase.from("citas")
      .insert({ grupo_id: sesion.grupoId, ...resto, ...(para ? { para } : {}), realizada: false })
      .select().single();
    if (error) { console.error("Error al añadir cita:", error); return; }
    setCitasRemoto((p) => p.some((c) => c.id === data.id) ? p :
      [...p, fromDb(data)].sort((a, b) =>
        `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`)));
  };

  const marcarRealizada = async (id: string, realizada: boolean) => {
    if (!sesion) {
      setCitasLocal((prev) => prev.map((c) => c.id === id ? { ...c, realizada } : c));
      return;
    }
    setCitasRemoto((p) => p.map((c) => c.id === id ? { ...c, realizada } : c));
    await supabase.from("citas").update({ realizada }).eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  const editar = async (id: string, datos: Partial<Omit<Cita, "id">>) => {
    if (!sesion) {
      setCitasLocal((prev) => prev.map((c) => c.id === id ? { ...c, ...datos } : c));
      return;
    }
    const cambiaDueno = datos.para !== undefined && (citasRemoto.find((c) => c.id === id)?.para ?? "") !== datos.para;
    const { para, ...resto } = datos;
    setCitasRemoto((p) => p.map((c) => c.id === id ? { ...c, ...datos } : c));
    await supabase.from("citas").update({ ...resto, ...(para || cambiaDueno ? { para: para ?? "" } : {}) })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  const eliminar = async (id: string) => {
    if (!sesion) {
      setCitasLocal((prev) => prev.filter((c) => c.id !== id));
      return;
    }
    setCitasRemoto((p) => p.filter((c) => c.id !== id));
    await supabase.from("citas").delete().eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  return { citas, agregar, marcarRealizada, editar, eliminar };
}
