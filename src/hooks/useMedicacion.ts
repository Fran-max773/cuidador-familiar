"use client";
import { useState, useEffect, useId } from "react";
import { useLocalStorage } from "./useLocalStorage";
import { supabase } from "@/lib/supabase";
import { getSesion } from "./useGrupo";
import { avisarFalloGrupo } from "@/lib/grupoConfig";
import { fechaLocal } from "@/lib/utils";
import { aplicarInfo, guardarInfoToma } from "@/lib/tomas";
import type { Medicacion } from "@/types";

function hoyStr() { return fechaLocal(); }
function haceNDiasStr(n: number) {
  const d = new Date(); d.setDate(d.getDate() - n);
  return fechaLocal(d);
}
function clave(fecha: string, hora: string) { return `${fecha}_${hora}`; }
function mananaStr() { const d = new Date(); d.setDate(d.getDate() + 1); return fechaLocal(d); }

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromDb(r: any): Medicacion {
  return {
    id: r.id,
    nombre: r.nombre,
    horas: r.horas ?? [],
    dosis: r.dosis ?? "",
    fechaInicio: r.fecha_inicio,
    fechaFin: r.fecha_fin,
    completadasEn: r.completadas_en ?? [],
    tomasInfo: r.tomas_info ?? {},
    para: r.para ?? "",
  };
}

export function useMedicacion() {
  const instanceId = useId();
  const [sesion, setSesion] = useState(getSesion);

  const [medicacionesLocal, setMedicacionesLocal] = useLocalStorage<Medicacion[]>("cf_medicaciones", []);
  const [medicacionesRemoto, setMedicacionesRemoto] = useState<Medicacion[]>([]);

  useEffect(() => { setSesion(getSesion()); }, []);

  useEffect(() => {
    if (!sesion) return;
    const hoy = hoyStr();

    const cargar = async () => {
      const { data, error } = await supabase
        .from("medicaciones")
        .select("*")
        .eq("grupo_id", sesion.grupoId)
        .lte("fecha_inicio", mananaStr()) // también lo que empieza mañana (cambio de dosis con tomas ya marcadas hoy)
        .gte("fecha_fin", haceNDiasStr(60)); // carga últimos 60 días para corrección
      if (error) { avisarFalloGrupo(error); return; }
      setMedicacionesRemoto((data ?? []).map(fromDb));
    };
    cargar();

    const channel = supabase
      .channel(`med-${sesion.grupoId}-${instanceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "medicaciones",
        filter: `grupo_id=eq.${sesion.grupoId}` },
        (payload) => {
          if (payload.eventType === "INSERT")
            setMedicacionesRemoto((p) => p.some((m) => m.id === payload.new.id) ? p : [...p, fromDb(payload.new)]);
          else if (payload.eventType === "UPDATE")
            setMedicacionesRemoto((p) => p.map((m) => m.id === payload.new.id ? fromDb(payload.new) : m));
        })
      // Supabase no entrega DELETE con filtro: se escucha sin filtro (solo trae el id)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "medicaciones" },
        (payload) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const id = (payload.old as any)?.id;
          if (id) setMedicacionesRemoto((p) => p.filter((m) => m.id !== id));
        })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [sesion?.grupoId, instanceId]);

  const hoy = hoyStr();

  // Medicamentos activos HOY → sección principal
  const medicaciones = sesion
    ? medicacionesRemoto.filter((m) => m.fechaInicio <= hoy && hoy <= m.fechaFin)
    : medicacionesLocal.filter((m) => m.fechaInicio <= hoy && hoy <= m.fechaFin);

  // Todos los cargados (últimos 3 días + hoy) → panel de corrección
  const medicacionesRecientes = sesion
    ? medicacionesRemoto.filter((m) => m.fechaInicio <= hoy)
    : medicacionesLocal.filter((m) => m.fechaFin >= haceNDiasStr(60) && m.fechaInicio <= hoy);

  // Pautas que empiezan mañana: al cambiar la dosis o las horas con tomas ya marcadas hoy, la nueva empieza mañana
  // y no se veía en Hoy; se volvía a editar y salía duplicada (revisión de código 1-ene-2027)
  const manana = mananaStr();
  const empiezanManana = (sesion ? medicacionesRemoto : medicacionesLocal).filter((m) => m.fechaInicio === manana);

  // ── Helpers de toma ────────────────────────────────────────────────────────
  const tomadaEn = (m: Medicacion, fecha: string, hora: string) =>
    m.completadasEn.includes(clave(fecha, hora));

  const tomadaHoy = (m: Medicacion, hora: string) => tomadaEn(m, hoy, hora);
  const todasTomadas = (m: Medicacion) => m.horas.every((h) => tomadaHoy(m, h));

  // ── Toggle para HOY (uso normal) ───────────────────────────────────────────
  const toggleToma = async (id: string, hora: string) => {
    if (!sesion) {
      setMedicacionesLocal((prev) =>
        prev.map((m) => {
          if (m.id !== id) return m;
          const k = clave(hoy, hora);
          const tomar = !m.completadasEn.includes(k);
          return {
            ...m,
            completadasEn: tomar ? [...m.completadasEn, k] : m.completadasEn.filter((c) => c !== k),
            tomasInfo: aplicarInfo(m.tomasInfo, k, tomar, ""),
          };
        })
      );
      return;
    }
    const med = medicacionesRemoto.find((m) => m.id === id);
    if (!med) return;
    const k = clave(hoy, hora);
    const tomar = !med.completadasEn.includes(k);
    const nuevas = tomar ? [...med.completadasEn, k] : med.completadasEn.filter((c) => c !== k);
    await supabase.from("medicaciones")
      .update({ completadas_en: nuevas })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
    const info = await guardarInfoToma(id, sesion.grupoId, k, tomar, sesion.miNombre);
    if (info) setMedicacionesRemoto((prev) => prev.map((m) => m.id === id ? { ...m, tomasInfo: info } : m));
  };

  // ── Toggle para CUALQUIER FECHA (corrección de días anteriores) ────────────
  const toggleTomaDia = async (id: string, fecha: string, hora: string) => {
    const k = clave(fecha, hora);

    if (!sesion) {
      setMedicacionesLocal((prev) =>
        prev.map((m) => {
          if (m.id !== id) return m;
          const tomar = !m.completadasEn.includes(k);
          return {
            ...m,
            completadasEn: tomar ? [...m.completadasEn, k] : m.completadasEn.filter((c) => c !== k),
            tomasInfo: aplicarInfo(m.tomasInfo, k, tomar, ""),
          };
        })
      );
      return;
    }
    const med = medicacionesRemoto.find((m) => m.id === id);
    if (!med) return;
    const tomar = !med.completadasEn.includes(k);
    const nuevas = tomar ? [...med.completadasEn, k] : med.completadasEn.filter((c) => c !== k);
    // Actualización optimista
    setMedicacionesRemoto((prev) =>
      prev.map((m) => m.id === id
        ? { ...m, completadasEn: nuevas, tomasInfo: aplicarInfo(m.tomasInfo, k, tomar, sesion.miNombre) }
        : m)
    );
    await supabase.from("medicaciones")
      .update({ completadas_en: nuevas })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
    await guardarInfoToma(id, sesion.grupoId, k, tomar, sesion.miNombre);
  };

  // ── CRUD ───────────────────────────────────────────────────────────────────
  // completadasEn/tomasInfo opcionales: al cambiar de pauta, las tomas ya marcadas hoy pasan a la nueva
  // Devuelve el id nuevo si se guardó (en modo grupo, null si falló el servidor)
  const agregar = async (datos: Omit<Medicacion, "id" | "completadasEn"> & { completadasEn?: string[] }): Promise<string | null> => {
    const completadas = datos.completadasEn ?? [];
    const info = datos.tomasInfo ?? {};
    if (!sesion) {
      const idNuevo = crypto.randomUUID();
      setMedicacionesLocal((prev) => [
        ...prev, { ...datos, id: idNuevo, completadasEn: completadas, tomasInfo: info },
      ]);
      return idNuevo;
    }
    const { data, error } = await supabase.from("medicaciones").insert({
      grupo_id: sesion.grupoId,
      nombre: datos.nombre, horas: datos.horas, dosis: datos.dosis,
      fecha_inicio: datos.fechaInicio, fecha_fin: datos.fechaFin,
      completadas_en: completadas,
      // Solo si no es de la persona cuidada: así, sin la columna en Supabase, lo de siempre sigue guardándose
      ...(datos.para ? { para: datos.para } : {}),
      ...(Object.keys(info).length ? { tomas_info: info } : {}),
    }).select().single();
    if (error) { console.error("Error al añadir medicación:", error); return null; }
    setMedicacionesRemoto((prev) => prev.some((m) => m.id === data.id) ? prev : [...prev, fromDb(data)]);
    return data.id as string;
  };

  // Devuelve true si se guardó. No toca las tomas (completadasEn/tomasInfo): otro familiar puede haber
  // marcado alguna mientras se editaba, y una copia vieja las pisaría.
  const editar = async (id: string, datos: Omit<Medicacion, "id" | "completadasEn">): Promise<boolean> => {
    const cambiaDueno = (medicacionesRemoto.find((m) => m.id === id)?.para ?? "") !== (datos.para ?? "");
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { tomasInfo: _t, completadasEn: _c, id: _i, ...cambios } = datos as typeof datos & { completadasEn?: unknown; id?: unknown };
    if (!sesion) {
      setMedicacionesLocal((prev) =>
        prev.map((m) => m.id === id ? { ...m, ...cambios } : m)
      );
      return true;
    }
    const { error } = await supabase.from("medicaciones").update({
      nombre: datos.nombre, horas: datos.horas, dosis: datos.dosis,
      fecha_inicio: datos.fechaInicio, fecha_fin: datos.fechaFin,
      // Solo si cambia de dueño o no es de la persona cuidada (mismo motivo que al añadir)
      ...(datos.para !== undefined && (datos.para || cambiaDueno) ? { para: datos.para } : {}),
    }).eq("id", id).eq("grupo_id", sesion.grupoId);
    if (error) { console.error("Error al editar medicación:", error); return false; }
    setMedicacionesRemoto((prev) =>
      prev.map((m) => m.id === id ? { ...m, ...cambios } : m)
    );
    return true;
  };

  const eliminar = async (id: string) => {
    if (!sesion) {
      setMedicacionesLocal((prev) => prev.filter((m) => m.id !== id));
      return;
    }
    setMedicacionesRemoto((prev) => prev.filter((m) => m.id !== id));
    await supabase.from("medicaciones").delete()
      .eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  return {
    medicaciones, medicacionesRecientes, empiezanManana,
    tomadaHoy, todasTomadas, tomadaEn,
    agregar, editar, toggleToma, toggleTomaDia, eliminar,
  };
}
