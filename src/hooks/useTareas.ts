"use client";
import { useState, useEffect, useId } from "react";
import { useLocalStorage } from "./useLocalStorage";
import { supabase } from "@/lib/supabase";
import { getSesion } from "./useGrupo";
import { avisarFalloGrupo } from "@/lib/grupoConfig";
import { ultimaQueToca, proximaQueToca, tocaEl, sumarDiasStr } from "@/lib/repeticion";
import type { Tarea, TareaRepetida } from "@/types";

// Fechas en hora local: toISOString() pasa a UTC y entre las 00:00 y las 02:00 daría el día anterior
function fechaLocal(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const HOY = fechaLocal(new Date());
// Días hacia atrás en los que se recuperan tareas sin hacer
export const DIAS_PENDIENTES = 60;
function inicioVentanaStr() {
  const d = new Date(); d.setDate(d.getDate() - DIAS_PENDIENTES);
  return fechaLocal(d);
}
// Próximos días que se enseñan en Hoy (tareas para otro día y la próxima vez de cada repetida)
const DIAS_PROXIMOS = 31;

// Repeticiones ya intentadas en esta carga de la página: TareasSection y BottomNav montan el hook
// a la vez y no deben crear la misma tarea dos veces (en grupo, además, lo impide un índice único)
const yaGeneradas = new Set<string>();

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function fromDb(r: any): Tarea {
  return {
    id: r.id,
    texto: r.texto,
    completada: r.completada,
    fecha: r.fecha,
    prioridad: r.prioridad ?? "normal",
    completadaPor: r.completada_por ?? "",
    asignadaA: r.asignada_a ?? "",
    creadaPor: r.creada_por ?? "",
    descartada: r.descartada ?? false,
    serieId: r.serie_id ?? undefined,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function repetidaFromDb(r: any): TareaRepetida {
  return {
    id: r.id,
    texto: r.texto,
    asignadaA: r.asignada_a ?? "",
    creadaPor: r.creada_por ?? "",
    frecuencia: r.frecuencia,
    diasSemana: r.dias_semana ?? [],
    diaMes: r.dia_mes ?? null,
    desde: r.desde,
    activa: r.activa ?? true,
    ultimaGenerada: r.ultima_generada ?? null,
  };
}

export type NuevaRepeticion = Pick<TareaRepetida, "frecuencia" | "diasSemana" | "diaMes">;

export interface Proxima {
  clave: string;
  fecha: string;
  texto: string;
  asignadaA?: string;
  tarea: Tarea;           // una tarea apuntada para otro día
}

export function useTareas({ generar = false }: { generar?: boolean } = {}) {
  // Cada instancia del hook (p.ej. TareasSection y BottomNav a la vez) necesita
  // su propio nombre de canal: Supabase reutiliza el canal si el nombre coincide,
  // y añadir un segundo .on() a un canal ya suscrito lanza un error.
  const instanceId = useId();
  const [sesion, setSesion] = useState(getSesion);
  const [tareasLocal, setTareasLocal, tareasLocalCargadas] = useLocalStorage<Tarea[]>("cf_tareas", []);
  const [tareasRemoto, setTareasRemoto] = useState<Tarea[]>([]);
  const [repetidasLocal, setRepetidasLocal, repetidasLocalCargadas] = useLocalStorage<TareaRepetida[]>("cf_tareas_repetidas", []);
  const [repetidasRemoto, setRepetidasRemoto] = useState<TareaRepetida[]>([]);
  const [repetidasRemotoCargadas, setRepetidasRemotoCargadas] = useState(false);
  // Tareas completadas que este dispositivo ha decidido dejar de ver hoy (no afecta a los demás)
  const [ocultas, setOcultas] = useLocalStorage<string[]>("cf_tareas_ocultas", []);

  useEffect(() => { setSesion(getSesion()); }, []);

  useEffect(() => {
    if (!sesion) return;

    const cargar = async () => {
      // Sin tope por arriba: también las apuntadas para otro día
      const { data, error } = await supabase
        .from("tareas")
        .select("*")
        .eq("grupo_id", sesion.grupoId)
        .gte("fecha", inicioVentanaStr());
      if (error) { avisarFalloGrupo(error); return; }
      setTareasRemoto((data ?? []).map(fromDb));
    };
    const cargarRepetidas = async () => {
      const { data, error } = await supabase
        .from("tareas_repetidas").select("*").eq("grupo_id", sesion.grupoId);
      // Sin aviso de «no se ha podido conectar»: si solo falla esto, el resto de la app va bien
      if (error) { console.error("Error al cargar tareas que se repiten:", error); return; }
      setRepetidasRemoto((data ?? []).map(repetidaFromDb));
      setRepetidasRemotoCargadas(true);
    };
    cargar();
    cargarRepetidas();

    const channel = supabase
      .channel(`tareas-${sesion.grupoId}-${instanceId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tareas",
        filter: `grupo_id=eq.${sesion.grupoId}` },
        (payload) => {
          if (payload.eventType === "INSERT")
            setTareasRemoto((p) => p.some((t) => t.id === payload.new.id) ? p : [...p, fromDb(payload.new)]);
          else if (payload.eventType === "UPDATE")
            setTareasRemoto((p) => p.map((t) => t.id === payload.new.id ? fromDb(payload.new) : t));
        })
      // Supabase no entrega DELETE con filtro: se escucha sin filtro (solo trae el id)
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "tareas" },
        (payload) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const id = (payload.old as any)?.id;
          if (id) setTareasRemoto((p) => p.filter((t) => t.id !== id));
        })
      .on("postgres_changes", { event: "*", schema: "public", table: "tareas_repetidas",
        filter: `grupo_id=eq.${sesion.grupoId}` },
        (payload) => {
          if (payload.eventType === "INSERT" || payload.eventType === "UPDATE") {
            const r = repetidaFromDb(payload.new);
            setRepetidasRemoto((p) => p.some((x) => x.id === r.id) ? p.map((x) => x.id === r.id ? r : x) : [...p, r]);
          }
        })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "tareas_repetidas" },
        (payload) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const id = (payload.old as any)?.id;
          if (id) setRepetidasRemoto((p) => p.filter((x) => x.id !== id));
        })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [sesion?.grupoId]);

  const todas = sesion ? tareasRemoto : tareasLocal;
  const repetidas = sesion ? repetidasRemoto : repetidasLocal;

  // Crea la tarea de la regla para esa fecha. La vez anterior que siga sin hacer se descarta sola
  // (queda en el historial como «descartada»): así un «cada día» sin marcar no acumula 60 pendientes.
  const traerDeOtroMovil = async (serieId: string, fecha: string) => {
    if (!sesion) return;
    for (const espera of [800, 2500, 6000]) {
      await new Promise((res) => setTimeout(res, espera));
      const { data } = await supabase.from("tareas").select("*")
        .eq("grupo_id", sesion.grupoId).eq("serie_id", serieId).gte("fecha", sumarDiasStr(fecha, -62));
      if (!data) continue;
      // Esa tarea y las veces anteriores (que el otro móvil pudo dar por descartadas)
      const llegadas = data.map(fromDb);
      setTareasRemoto((prev) => {
        const porId = new Map(llegadas.map((t) => [t.id, t]));
        const actualizadas = prev.map((t) => porId.get(t.id) ?? t);
        return [...actualizadas, ...llegadas.filter((t) => !prev.some((x) => x.id === t.id))];
      });
      if (llegadas.some((t) => t.fecha === fecha)) return;
    }
  };

  const crearDeRegla = async (r: TareaRepetida, fecha: string, clave: string) => {
    const nueva = (id: string): Tarea => ({ id, texto: r.texto, completada: false, fecha, prioridad: "normal",
      asignadaA: r.asignadaA ?? "", serieId: r.id });
    const esAnteriorSinHacer = (t: Tarea) => t.serieId === r.id && t.fecha < fecha && !t.completada && !t.descartada;
    if (!sesion) {
      setTareasLocal((prev) => {
        const lista = prev.map((t) => esAnteriorSinHacer(t) ? { ...t, descartada: true } : t);
        return lista.some((t) => t.serieId === r.id && t.fecha === fecha) ? lista : [...lista, nueva(crypto.randomUUID())];
      });
      setRepetidasLocal((prev) => prev.map((x) => x.id === r.id ? { ...x, ultimaGenerada: fecha } : x));
      return;
    }
    // 1) Reservar la fecha en la regla: solo sigue el móvil que consigue cambiarla. Así una tarea
    //    que otro familiar ya creó y borró (o movió) no vuelve a salir.
    const previa = r.ultimaGenerada ?? null;
    const { data: reservada, error: errReserva } = await supabase.from("tareas_repetidas")
      .update({ ultima_generada: fecha })
      .eq("id", r.id).eq("grupo_id", sesion.grupoId)
      .or(`ultima_generada.is.null,ultima_generada.lt.${fecha}`)
      .select("id");
    if (errReserva) { console.error("Error al preparar tarea repetida:", errReserva); yaGeneradas.delete(clave); return; }
    setRepetidasRemoto((prev) => prev.map((x) => x.id === r.id ? { ...x, ultimaGenerada: fecha } : x));
    if (!reservada || reservada.length === 0) {
      // Ya lo hizo otro móvil. Si los dos abrieron a la vez, su aviso de Realtime pudo llegar antes de que
      // este móvil estuviera escuchando, y la tarea no salía hasta recargar (prueba en grupo 28-dic):
      // se trae de la base de datos, con un par de reintentos porque el otro puede estar aún creándola.
      await traerDeOtroMovil(r.id, fecha);
      return;
    }
    // 2) Crear la tarea
    const { data, error } = await supabase.from("tareas").insert({
      grupo_id: sesion.grupoId, texto: r.texto, completada: false, fecha, prioridad: "normal",
      completada_por: "", asignada_a: r.asignadaA ?? "", creada_por: r.creadaPor ?? "", serie_id: r.id,
    }).select().single();
    // 23505 = ya existe esa tarea ese día (índice único serie + fecha): no es un error
    if (error && error.code !== "23505") {
      console.error("Error al crear tarea repetida:", error);
      // Devolver la reserva para que se pueda reintentar
      await supabase.from("tareas_repetidas").update({ ultima_generada: previa })
        .eq("id", r.id).eq("grupo_id", sesion.grupoId).eq("ultima_generada", fecha);
      setRepetidasRemoto((prev) => prev.map((x) => x.id === r.id ? { ...x, ultimaGenerada: previa } : x));
      yaGeneradas.delete(clave);
      return;
    }
    if (data) setTareasRemoto((prev) => prev.some((t) => t.id === data.id) ? prev : [...prev, fromDb(data)]);
    else await traerDeOtroMovil(r.id, fecha);
    // 3) Descartar la vez anterior sin hacer
    setTareasRemoto((prev) => prev.map((t) => esAnteriorSinHacer(t) ? { ...t, descartada: true } : t));
    await supabase.from("tareas").update({ descartada: true })
      .eq("grupo_id", sesion.grupoId).eq("serie_id", r.id).lt("fecha", fecha)
      .eq("completada", false).eq("descartada", false);
  };

  // ── Crear la tarea de hoy (o la última que tocaba) de cada repetida ──
  // Solo se crea la ÚLTIMA vez que tocaba: si la app no se abrió el domingo, el lunes sale
  // «de ayer», pero no se acumulan cinco paseos sin hacer. Solo lo hace la instancia de Hoy.
  const listas = sesion ? repetidasRemotoCargadas : (tareasLocalCargadas && repetidasLocalCargadas);
  useEffect(() => {
    if (!generar || !listas) return;
    for (const r of repetidas) {
      if (!r.activa) continue;
      const f = ultimaQueToca(r, HOY);
      if (!f || (r.ultimaGenerada && r.ultimaGenerada >= f)) continue;
      const clave = `${r.id}_${f}`;
      if (yaGeneradas.has(clave)) continue;
      yaGeneradas.add(clave);
      crearDeRegla(r, f, clave);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [generar, listas, repetidas]);

  const tareas = todas.filter((t) => t.fecha === HOY && !ocultas.includes(t.id));

  // Tareas de días pasados (últimos 60) que nadie hizo ni descartó: siguen pendientes
  const pendientesAnteriores = todas
    .filter((t) => t.fecha < HOY && t.fecha >= inicioVentanaStr() && !t.completada && !t.descartada)
    .sort((a, b) => b.fecha.localeCompare(a.fecha));

  // Próximos días: tareas apuntadas para otro día (las que se repiten van en su propia lista, «Se repiten»)
  const limite = sumarDiasStr(HOY, DIAS_PROXIMOS);
  const proximas: Proxima[] = todas
    .filter((t) => t.fecha > HOY && t.fecha <= limite && !t.completada && !t.descartada)
    .map((t) => ({ clave: t.id, fecha: t.fecha, texto: t.texto, asignadaA: t.asignadaA, tarea: t }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const masAdelante = todas.filter((t) => t.fecha > limite && !t.completada && !t.descartada).length;

  // Todas las tareas que se repiten, con su próxima vez (también las que empiezan dentro de mucho)
  const reglasActivas = repetidas.filter((r) => r.activa)
    .map((r) => ({ regla: r, proxima: r.desde > HOY ? (tocaEl(r, r.desde) ? r.desde : proximaQueToca(r, r.desde)) : proximaQueToca(r, HOY) }))
    .sort((a, b) => (a.proxima ?? "9").localeCompare(b.proxima ?? "9"));

  const reglaDe = (t: Tarea) => (t.serieId ? repetidas.find((r) => r.id === t.serieId) : undefined);

  const descartar = async (id: string) => {
    if (!sesion) {
      setTareasLocal((prev) => prev.map((t) => t.id === id ? { ...t, descartada: true } : t));
      return;
    }
    setTareasRemoto((p) => p.map((t) => t.id === id ? { ...t, descartada: true } : t));
    await supabase.from("tareas").update({ descartada: true })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  const agregar = async (texto: string, prioridad: Tarea["prioridad"] = "normal", asignadaA = "", fecha = HOY) => {
    if (!sesion) {
      setTareasLocal((prev) => [
        ...prev,
        { id: crypto.randomUUID(), texto, completada: false, fecha, prioridad, asignadaA },
      ]);
      return true;
    }
    const { data, error } = await supabase.from("tareas").insert({
      grupo_id: sesion.grupoId, texto, completada: false,
      fecha, prioridad, completada_por: "", asignada_a: asignadaA, creada_por: sesion.miNombre,
    }).select().single();
    if (error) { console.error("Error al añadir tarea:", error); return false; }
    setTareasRemoto((prev) => prev.some((t) => t.id === data.id) ? prev : [...prev, fromDb(data)]);
    return true;
  };

  // Crea la regla; la tarea del primer día la crea el efecto de arriba cuando toca
  const agregarRepetida = async (texto: string, asignadaA: string, desde: string, rep: NuevaRepeticion) => {
    if (!sesion) {
      setRepetidasLocal((prev) => [...prev, {
        id: crypto.randomUUID(), texto, asignadaA, frecuencia: rep.frecuencia, diasSemana: rep.diasSemana,
        diaMes: rep.diaMes ?? null, desde, activa: true, ultimaGenerada: null,
      }]);
      return true;
    }
    const { data, error } = await supabase.from("tareas_repetidas").insert({
      grupo_id: sesion.grupoId, texto, asignada_a: asignadaA, creada_por: sesion.miNombre,
      frecuencia: rep.frecuencia, dias_semana: rep.diasSemana, dia_mes: rep.diaMes ?? null, desde, activa: true,
    }).select().single();
    if (error) { console.error("Error al crear tarea que se repite:", error); return false; }
    setRepetidasRemoto((prev) => prev.some((r) => r.id === data.id) ? prev : [...prev, repetidaFromDb(data)]);
    return true;
  };

  type CambiosRegla = Partial<Pick<TareaRepetida, "frecuencia" | "diasSemana" | "diaMes" | "activa" | "texto" | "asignadaA">>;
  const cambiarRepetida = async (id: string, cambiosPedidos: CambiosRegla) => {
    // Al cambiar la frecuencia, se limpian los datos de las otras (días de la semana, día del mes)
    const cambios: CambiosRegla = { ...cambiosPedidos };
    if (cambios.frecuencia !== undefined) {
      if (cambios.frecuencia !== "semana") cambios.diasSemana = [];
      if (cambios.frecuencia !== "mes") cambios.diaMes = null;
    }
    if (!sesion) {
      setRepetidasLocal((prev) => prev.map((r) => r.id === id ? { ...r, ...cambios } : r));
      return true;
    }
    const antes = repetidasRemoto.find((r) => r.id === id);
    setRepetidasRemoto((prev) => prev.map((r) => r.id === id ? { ...r, ...cambios } : r));
    const fila: Record<string, unknown> = {};
    if (cambios.frecuencia !== undefined) fila.frecuencia = cambios.frecuencia;
    if (cambios.diasSemana !== undefined) fila.dias_semana = cambios.diasSemana;
    if (cambios.diaMes !== undefined) fila.dia_mes = cambios.diaMes;
    if (cambios.activa !== undefined) fila.activa = cambios.activa;
    if (cambios.texto !== undefined) fila.texto = cambios.texto;
    if (cambios.asignadaA !== undefined) fila.asignada_a = cambios.asignadaA;
    const { error } = await supabase.from("tareas_repetidas").update(fila).eq("id", id).eq("grupo_id", sesion.grupoId);
    if (error) {
      console.error("Error al cambiar tarea que se repite:", error);
      if (antes) setRepetidasRemoto((prev) => prev.map((r) => r.id === id ? antes : r));
      return false;
    }
    return true;
  };

  // «Dejar de repetir»: deja de crear tareas nuevas; las ya creadas siguen (y su historial)
  const dejarDeRepetir = (id: string) => cambiarRepetida(id, { activa: false });

  // Deja de mostrar una tarea completada en "Hoy" solo para este dispositivo
  const archivar = (id: string) => {
    setOcultas((prev) => prev.includes(id) ? prev : [...prev, id]);
  };

  const toggleCompletar = async (id: string) => {
    if (!sesion) {
      setTareasLocal((prev) =>
        prev.map((t) => t.id === id ? { ...t, completada: !t.completada } : t)
      );
      return;
    }
    const tarea = tareasRemoto.find((t) => t.id === id);
    if (!tarea) return;
    const completada = !tarea.completada;
    // Optimista
    setTareasRemoto((p) => p.map((t) => t.id === id
      ? { ...t, completada, completadaPor: completada ? sesion.miNombre : "" }
      : t));
    await supabase.from("tareas")
      .update({ completada, completada_por: completada ? sesion.miNombre : "" })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  // Cambiar texto o persona. Si la tarea se repite, vale también para las próximas veces.
  const editar = async (id: string, texto: string, asignadaA = "") => {
    const actual = todas.find((x) => x.id === id);
    const regla = actual ? reglaDe(actual) : undefined;
    const okRegla = regla?.activa ? await cambiarRepetida(regla.id, { texto, asignadaA }) : true;
    if (!sesion) {
      setTareasLocal((prev) => prev.map((t) => t.id === id ? { ...t, texto, asignadaA } : t));
      return okRegla;
    }
    setTareasRemoto((p) => p.map((t) => t.id === id ? { ...t, texto, asignadaA } : t));
    const { error } = await supabase.from("tareas").update({ texto, asignada_a: asignadaA })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
    if (error) {
      console.error("Error al cambiar la tarea:", error);
      if (actual) setTareasRemoto((p) => p.map((t) => t.id === id ? actual : t));
      return false;
    }
    return okRegla;
  };

  // «Borrar y no repetir más»: deja de repetirse y se borra esta (lo de días anteriores sigue en el historial)
  const borrarYNoRepetir = async (tareaId: string, reglaId: string) => {
    const ok = await dejarDeRepetir(reglaId);
    if (!ok) return false;
    await eliminar(tareaId);
    return true;
  };

  // «Pasar a otro día»: solo cambia la fecha de esta tarea (si se repite, la regla no cambia)
  const moverDia = async (id: string, fecha: string) => {
    if (!sesion) {
      setTareasLocal((prev) => prev.map((t) => t.id === id ? { ...t, fecha } : t));
      return true;
    }
    const antes = tareasRemoto.find((t) => t.id === id)?.fecha;
    setTareasRemoto((p) => p.map((t) => t.id === id ? { ...t, fecha } : t));
    const { error } = await supabase.from("tareas").update({ fecha }).eq("id", id).eq("grupo_id", sesion.grupoId);
    if (error) {
      // 23505: ese día ya hay otra vez de la misma tarea repetida
      console.error("Error al cambiar el día:", error);
      if (antes) setTareasRemoto((p) => p.map((t) => t.id === id ? { ...t, fecha: antes } : t));
      return false;
    }
    return true;
  };

  const eliminar = async (id: string) => {
    if (!sesion) {
      setTareasLocal((prev) => prev.filter((t) => t.id !== id));
      return;
    }
    setTareasRemoto((p) => p.filter((t) => t.id !== id));
    await supabase.from("tareas").delete()
      .eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  const togglePrioridad = async (id: string) => {
    if (!sesion) {
      setTareasLocal((prev) =>
        prev.map((t) => t.id === id
          ? { ...t, prioridad: t.prioridad === "alta" ? "normal" : "alta" }
          : t)
      );
      return;
    }
    const tarea = tareasRemoto.find((t) => t.id === id);
    if (!tarea) return;
    const nueva: Tarea["prioridad"] = tarea.prioridad === "alta" ? "normal" : "alta";
    setTareasRemoto((p) => p.map((t) => t.id === id ? { ...t, prioridad: nueva } : t));
    await supabase.from("tareas").update({ prioridad: nueva })
      .eq("id", id).eq("grupo_id", sesion.grupoId);
  };

  return {
    tareas, pendientesAnteriores, proximas, masAdelante, reglasActivas, reglaDe, hoy: HOY,
    agregar, agregarRepetida, cambiarRepetida, dejarDeRepetir, borrarYNoRepetir, moverDia,
    toggleCompletar, descartar, editar, eliminar, togglePrioridad, archivar,
  };
}
