"use client";
import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";
import type { Medicacion, Tarea, TareaRepetida, Cita, Medicion, PerfilFamiliar, Incidencia } from "@/types";
import { GRUPOS_DISPONIBLES } from "@/lib/grupoConfig";
import { CLAVE_YO } from "@/lib/personasMedicion";

// «Para mí» sin grupo ("__yo__") pasa a ser el nombre de quien crea el grupo; "" (persona cuidada) se queda igual.
// Solo se manda si en la lista hay algo propio (así, sin la columna en Supabase, se sigue subiendo lo de siempre),
// y entonces en TODAS las filas: en un insert de varias filas, una clave que falta en alguna puede llegar como
// null y la columna es NOT NULL, y el insert entero fallaría (como el grupo vacío del 27-nov).
// nombreAnterior: mi nombre en un grupo anterior (lo traído con «Traer mis datos» antes de este arreglo lo lleva)
const paraAlSubir = (para: string | undefined, miNombre: string, hayPropias: boolean, nombreAnterior: string | null) =>
  !hayPropias ? {} : { para: !para ? "" : para === CLAVE_YO || (nombreAnterior && para === nombreAnterior) ? miNombre : para };

export interface SesionGrupo {
  grupoId: string;
  codigo: string;
  miNombre: string;
  esPrincipal: boolean;
}

const CLAVE = "cf_grupo_sesion";

// Sesión de grupo activa. Con los grupos desactivados devuelve null y toda la app trabaja en local.
export function getSesion(): SesionGrupo | null {
  if (!GRUPOS_DISPONIBLES) return null;
  return getSesionGuardada();
}

// Sesión guardada en el dispositivo, esté o no activa (para avisar de que el grupo está en pausa)
export function getSesionGuardada(): SesionGrupo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(CLAVE);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function setSesion(s: SesionGrupo) {
  localStorage.setItem(CLAVE, JSON.stringify(s));
}

function generarCodigo(): string {
  const palabras = ["LUNA","SOL","MAR","RIO","PAZ","LUZ","OLA","VID","ROSA","NUBE"];
  const palabra = palabras[Math.floor(Math.random() * palabras.length)];
  const num = Math.floor(1000 + Math.random() * 9000);
  return `${palabra}-${num}`;
}

// Sube todos los datos locales a Supabase al crear un grupo.
// Con identificadores NUEVOS: si el móvil trae datos copiados de otro grupo ("Traer mis datos"), sus ids ya existen
// en Supabase y el insert entero fallaba por duplicado (incidente 27-nov-2026: grupo creado vacío).
// Los datos del dispositivo no se tocan (salvo las mediciones del familiar, que se quitan para no duplicarlas).
async function migrarDatosLocales(grupoId: string, miNombre: string) {
  const nombreAnterior = getSesionGuardada()?.miNombre ?? null;
  const nuevoId = () => crypto.randomUUID();
  const fallo = (tabla: string, error: unknown) => { if (error) console.error(`No se pudo subir ${tabla} al grupo:`, error); };
  try {
    const meds: Medicacion[] = JSON.parse(localStorage.getItem("cf_medicaciones") ?? "[]");
    if (meds.length) {
      const { error } = await supabase.from("medicaciones").insert(
        meds.map((m) => ({
          id: nuevoId(),
          grupo_id: grupoId,
          nombre: m.nombre,
          horas: m.horas,
          dosis: m.dosis,
          fecha_inicio: m.fechaInicio,
          fecha_fin: m.fechaFin,
          completadas_en: m.completadasEn,
          ...paraAlSubir(m.para, miNombre, meds.some((x) => !!x.para), nombreAnterior),
          // Las tomas marcadas en este dispositivo las marcó quien crea el grupo
          tomas_info: Object.fromEntries(Object.entries(m.tomasInfo ?? {})
            .map(([k, v]) => [k, { ...v, por: v.por || miNombre }])),
        }))
      );
      fallo("medicaciones", error);
    }

    // Tareas que se repiten: ids nuevos y el mapa viejo → nuevo para enlazar sus tareas (serie_id)
    const repetidas: TareaRepetida[] = JSON.parse(localStorage.getItem("cf_tareas_repetidas") ?? "[]");
    const nuevaSerie = new Map<string, string>();
    if (repetidas.length) {
      const filas = repetidas.map((r) => {
        const id = nuevoId();
        nuevaSerie.set(r.id, id);
        return {
          id, grupo_id: grupoId, texto: r.texto, asignada_a: r.asignadaA ?? "", creada_por: r.creadaPor || miNombre,
          frecuencia: r.frecuencia, dias_semana: r.diasSemana ?? [], dia_mes: r.diaMes ?? null,
          desde: r.desde, activa: r.activa, ultima_generada: r.ultimaGenerada ?? null,
        };
      });
      const { error } = await supabase.from("tareas_repetidas").insert(filas);
      fallo("tareas_repetidas", error);
      if (error) nuevaSerie.clear();
    }

    const tareas: Tarea[] = JSON.parse(localStorage.getItem("cf_tareas") ?? "[]");
    // Una sola tarea por (serie, día): el índice único del grupo rechazaría el insert ENTERO si hubiera dos
    // (la repetida duplicada se salta: subirla sin serie la dejaba doble en la lista)
    const vistas = new Set<string>();
    const serieDe = (t: Tarea) => (t.serieId ? nuevaSerie.get(t.serieId) : undefined) ?? null;
    const tareasSubir = tareas.filter((t) => {
      const s = serieDe(t);
      if (!s) return true;
      const k = `${s}_${t.fecha}`;
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    });
    if (tareasSubir.length) {
      const { error } = await supabase.from("tareas").insert(
        tareasSubir.map((t) => ({
          id: nuevoId(),
          grupo_id: grupoId,
          texto: t.texto,
          completada: t.completada,
          fecha: t.fecha,
          prioridad: t.prioridad,
          completada_por: t.completadaPor ?? "",
          asignada_a: t.asignadaA ?? "",
          creada_por: t.creadaPor ?? "",
          descartada: !!t.descartada,
          serie_id: serieDe(t),
        }))
      );
      fallo("tareas", error);
    }

    // Diario: se comparte con toda la familia (lo apuntado aquí lo apuntó quien crea el grupo)
    const incidencias: Incidencia[] = JSON.parse(localStorage.getItem("cf_incidencias") ?? "[]");
    if (incidencias.length) {
      const { error } = await supabase.from("incidencias").insert(
        incidencias.map((i) => ({
          id: nuevoId(), grupo_id: grupoId, fecha: i.fecha, hora: i.hora ?? "", tipo: i.tipo,
          texto: i.texto ?? "", apuntada_por: i.apuntadaPor || miNombre,
        }))
      );
      fallo("incidencias", error);
    }

    const citas: Cita[] = JSON.parse(localStorage.getItem("cf_citas") ?? "[]");
    if (citas.length) {
      const { error } = await supabase.from("citas").insert(
        citas.map((c) => ({
          id: nuevoId(),
          grupo_id: grupoId,
          tipo: c.tipo,
          titulo: c.titulo,
          fecha: c.fecha,
          hora: c.hora,
          lugar: c.lugar ?? "",
          notas: c.notas ?? "",
          realizada: !!c.realizada,
          ...paraAlSubir(c.para, miNombre, citas.some((x) => !!x.para), nombreAnterior),
        }))
      );
      fallo("citas", error);
    }

    // Solo se suben las del familiar: las del cuidador u otras personas siguen privadas en el dispositivo
    const mediciones: Medicion[] = JSON.parse(localStorage.getItem("cf_mediciones") ?? "[]");
    let nombreFamiliar = "";
    try { nombreFamiliar = (JSON.parse(localStorage.getItem("cf_perfil") ?? "{}") as PerfilFamiliar).nombre?.trim() ?? ""; } catch { /* sin perfil */ }
    const familiar = nombreFamiliar || "Mi familiar";
    const delFamiliar = mediciones.filter((m) => m.persona === familiar);
    if (delFamiliar.length) {
      const { error } = await supabase.from("mediciones").insert(
        delFamiliar.map((m) => ({
          id: nuevoId(),
          grupo_id: grupoId,
          tipo: m.tipo,
          valor: m.valor,
          valor2: m.valor2 ?? null,
          persona: m.persona,
          registrada_por: miNombre,
          fecha: m.fecha,
          hora: m.hora,
          notas: m.notas ?? "",
        }))
      );
      fallo("mediciones", error);
      // Ya están en el grupo: quitarlas del dispositivo para que no aparezcan duplicadas
      if (!error) {
        const subidas = new Set(delFamiliar.map((m) => m.id));
        localStorage.setItem("cf_mediciones", JSON.stringify(mediciones.filter((m) => !subidas.has(m.id))));
      }
    }
  } catch {
    // La migración es best-effort: si falla no bloqueamos la creación del grupo
  }
}

export function useGrupo() {
  const [sesion, setSesionState] = useState<SesionGrupo | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setSesionState(getSesion());
  }, []);

  const crearGrupo = async (miNombre: string) => {
    if (!miNombre.trim()) { setError("Escribe tu nombre."); return false; }
    setCargando(true); setError("");
    try {
      const codigo = generarCodigo();

      const { data: grupo, error: eGrupo } = await supabase
        .from("grupos")
        .insert({ codigo })
        .select()
        .single();
      if (eGrupo) throw eGrupo;

      const { error: eMiembro } = await supabase
        .from("miembros")
        .insert({ grupo_id: grupo.id, nombre: miNombre.trim(), es_principal: true });
      if (eMiembro) throw eMiembro;

      // Subir datos locales para que los familiares que se unan después los vean
      await migrarDatosLocales(grupo.id, miNombre.trim());

      const s: SesionGrupo = {
        grupoId: grupo.id,
        codigo: grupo.codigo,
        miNombre: miNombre.trim(),
        esPrincipal: true,
      };
      setSesion(s);
      setSesionState(s);
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message
        : (typeof e === "object" && e !== null && "message" in e)
          ? String((e as { message: unknown }).message)
          : "Error al crear el grupo.";
      setError(msg);
      return false;
    } finally { setCargando(false); }
  };

  const unirseAGrupo = async (codigo: string, miNombre: string) => {
    if (!codigo.trim() || !miNombre.trim()) {
      setError("Rellena el código y tu nombre."); return false;
    }
    setCargando(true); setError("");
    try {
      const { data: grupo, error: eGrupo } = await supabase
        .from("grupos")
        .select()
        .eq("codigo", codigo.trim().toUpperCase())
        .single();
      if (eGrupo || !grupo) { setError("Código no encontrado. Compruébalo e inténtalo de nuevo."); return false; }

      const { error: eMiembro } = await supabase
        .from("miembros")
        .insert({ grupo_id: grupo.id, nombre: miNombre.trim(), es_principal: false });
      if (eMiembro) throw eMiembro;

      const s: SesionGrupo = {
        grupoId: grupo.id,
        codigo: grupo.codigo,
        miNombre: miNombre.trim(),
        esPrincipal: false,
      };
      setSesion(s);
      setSesionState(s);
      return true;
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message
        : (typeof e === "object" && e !== null && "message" in e)
          ? String((e as { message: unknown }).message)
          : "Error al unirse al grupo.";
      setError(msg);
      return false;
    } finally { setCargando(false); }
  };

  const salirDelGrupo = () => {
    localStorage.removeItem(CLAVE);
    setSesionState(null);
  };

  // El nombre de miembro se guarda como texto en varias tablas (no hay id de miembro),
  // así que hay que cambiarlo en todas para no perder lo asignado a esa persona.
  const cambiarNombre = async (nuevoNombre: string): Promise<boolean> => {
    const actual = getSesion();
    const nuevo = nuevoNombre.trim();
    if (!actual) return false;
    if (!nuevo) { setError("Escribe un nombre."); return false; }
    if (nuevo === actual.miNombre) return true;
    setCargando(true); setError("");
    try {
      const g = actual.grupoId;
      const viejo = actual.miNombre;

      const { data: existentes } = await supabase.from("miembros").select("nombre").eq("grupo_id", g);
      if ((existentes ?? []).some((m) => m.nombre.toLowerCase() === nuevo.toLowerCase())) {
        setError("Ya hay alguien con ese nombre en el grupo. Elige otro.");
        return false;
      }

      const { error: eMiembro } = await supabase.from("miembros")
        .update({ nombre: nuevo }).eq("grupo_id", g).eq("nombre", viejo);
      if (eMiembro) throw eMiembro;

      await Promise.all([
        supabase.from("tareas").update({ asignada_a: nuevo }).eq("grupo_id", g).eq("asignada_a", viejo),
        supabase.from("tareas").update({ completada_por: nuevo }).eq("grupo_id", g).eq("completada_por", viejo),
        supabase.from("tareas").update({ creada_por: nuevo }).eq("grupo_id", g).eq("creada_por", viejo),
        supabase.from("mediciones").update({ persona: nuevo }).eq("grupo_id", g).eq("persona", viejo),
        supabase.from("mediciones").update({ registrada_por: nuevo }).eq("grupo_id", g).eq("registrada_por", viejo),
        // Pastillas y citas propias (camino B, 30-dic): si la columna aún no existe, no pasa nada
        supabase.from("medicaciones").update({ para: nuevo }).eq("grupo_id", g).eq("para", viejo),
        supabase.from("citas").update({ para: nuevo }).eq("grupo_id", g).eq("para", viejo),
      ]);

      // Quién marcó cada toma de medicación (va dentro de tomas_info, por medicamento)
      const { data: medsInfo } = await supabase.from("medicaciones").select("id, tomas_info").eq("grupo_id", g);
      await Promise.all((medsInfo ?? [])
        .filter((m) => Object.values(m.tomas_info ?? {}).some((v) => (v as { por?: string }).por === viejo))
        .map((m) => supabase.from("medicaciones").update({
          tomas_info: Object.fromEntries(Object.entries(m.tomas_info ?? {}).map(([k, v]) => {
            const t = v as { por: string; en: string };
            return [k, t.por === viejo ? { ...t, por: nuevo } : t];
          })),
        }).eq("id", m.id).eq("grupo_id", g)));

      // Mediciones privadas de este dispositivo apuntadas con el nombre antiguo
      try {
        const locales: Medicion[] = JSON.parse(localStorage.getItem("cf_mediciones") ?? "[]");
        localStorage.setItem("cf_mediciones", JSON.stringify(
          locales.map((m) => (m.persona === viejo ? { ...m, persona: nuevo } : m))
        ));
      } catch { /* sin mediciones locales */ }
      // Pastillas y citas propias guardadas en el dispositivo con el nombre antiguo (grupos en pausa)
      for (const clave of ["cf_medicaciones", "cf_citas"]) {
        try {
          const lista: { para?: string }[] = JSON.parse(localStorage.getItem(clave) ?? "[]");
          if (lista.some((x) => x.para === viejo))
            localStorage.setItem(clave, JSON.stringify(lista.map((x) => (x.para === viejo ? { ...x, para: nuevo } : x))));
        } catch { /* sin datos locales */ }
      }

      const s: SesionGrupo = { ...actual, miNombre: nuevo };
      setSesion(s);
      setSesionState(s);
      return true;
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "No se ha podido cambiar el nombre.");
      return false;
    } finally { setCargando(false); }
  };

  return { sesion, cargando, error, crearGrupo, unirseAGrupo, salirDelGrupo, cambiarNombre };
}
