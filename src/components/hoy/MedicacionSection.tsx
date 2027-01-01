"use client";
import { useEffect, useId, useState } from "react";
import { Check, Plus, Trash2, Pencil, CalendarRange, Clock, X, ChevronDown } from "lucide-react";
import type { Medicacion } from "@/types";
import { useMedicacion } from "@/hooks/useMedicacion";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { BotonAnadir } from "@/components/ui/BotonAnadir";
import { Modal } from "@/components/ui/Modal";
import { cn, fechaLocal } from "@/lib/utils";
import { textoToma } from "@/lib/tomas";
import { useBorradoDiferido } from "@/hooks/useBorradoDiferido";
import { AvisoDeshacer } from "@/components/ui/AvisoDeshacer";
import { CabeceraPlegable, useAvisarUrgente, type PropsPlegable, type TonoResumen } from "@/components/hoy/CabeceraPlegable";
import { useHoraActual, aMinutos } from "@/hooks/useHoraActual";
import { getSesion } from "@/hooks/useGrupo";
import {
  PARA_CUIDADA, PARA_YO, paraMio, miNombreEnEsteMovil, duenoDe, ordenDuenos,
  nombreCuidada, tituloBloque, nombreCorto,
} from "@/lib/paraQuien";

// ── Duraciones ──────────────────────────────────────────────────────────────

const DURACIONES = [
  { label: "Solo hoy",  dias: 0  },
  { label: "1 semana",  dias: 6  },
  { label: "1 mes",     dias: 29 },
  { label: "3 meses",   dias: 89 },
];

// Atajos para rellenar varias horas de golpe
const ATAJOS_HORAS = [
  { label: "1 al día (×1)",  horas: ["08:00"] },
  { label: "Cada 12h (×2)", horas: ["08:00", "20:00"] },
  { label: "Cada 8h (×3)",  horas: ["08:00", "14:00", "22:00"] },
  { label: "Cada 6h (×4)",  horas: ["08:00", "14:00", "20:00", "02:00"] },
];

function sumarDias(base: string, dias: number): string {
  const d = new Date(base + "T00:00:00");
  d.setDate(d.getDate() + dias);
  return fechaLocal(d);
}

function diasRestantes(fechaFin: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  return Math.round((new Date(fechaFin + "T00:00:00").getTime() - hoy.getTime()) / 86400000);
}

// ── ¿Para quién es? ─────────────────────────────────────────────────────────
// A nivel de módulo (nada de componentes dentro de componentes). Lo usan también las citas.
export function ElegirPara({ para, onPara, cuidada, miPara, miNombre, texto, textoGrupo, original }: {
  para: string; onPara: (p: string) => void; cuidada: string; miPara: string; miNombre: string | null;
  texto: string; textoGrupo: string;
  /** Al editar, de quién era: si se cambia, se avisa de que se mueve con lo ya apuntado */
  original?: string;
}) {
  const idTitulo = useId();
  const actual = duenoDe(para, miNombre);
  const cambiaDueno = original !== undefined && duenoDe(original, miNombre) !== actual;
  const enGrupo = miPara !== PARA_YO;
  // De otro miembro del grupo (lo apuntó Pepe «para mí»): se enseña como tercera opción para no cambiarlo sin querer
  const otro = actual !== PARA_CUIDADA && actual !== PARA_YO ? actual : null;
  const opciones = [
    { valor: PARA_CUIDADA, etiqueta: cuidada === "tu familiar" ? "Mi familiar" : cuidada, activa: actual === PARA_CUIDADA },
    { valor: miPara, etiqueta: "Para mí", activa: actual === PARA_YO },
    ...(otro ? [{ valor: para, etiqueta: otro, activa: true }] : []),
  ];
  return (
    <div>
      <p id={idTitulo} className="block text-sm font-medium text-gray-700 mb-2">¿Para quién es?</p>
      <div role="radiogroup" aria-labelledby={idTitulo} className={cn("grid gap-2", otro ? "grid-cols-3" : "grid-cols-2")}>
        {opciones.map((o) => (
          <button
            key={o.etiqueta}
            type="button"
            role="radio"
            aria-checked={o.activa}
            onClick={() => onPara(o.valor)}
            className={cn(
              // Sin animación: el cambio de color tiene que verse al instante (revisión de uso)
              "min-h-[48px] px-2 rounded-xl text-base font-medium border truncate",
              o.activa ? "bg-sage-500 text-white border-sage-500" : "border-beige-200 text-gray-700 hover:bg-beige-100"
            )}
          >
            {o.activa ? "✓ " : ""}{o.etiqueta}
          </button>
        ))}
      </div>
      {actual === PARA_YO && (
        <p className="text-xs text-gray-600 mt-1.5">
          {texto}{enGrupo ? ` ${textoGrupo}` : ""}
        </p>
      )}
      {cambiaDueno && (
        <p className="text-sm text-sky-800 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 mt-2">
          Al guardar, pasa con todo lo ya apuntado a {actual === PARA_YO ? "tus cosas" : actual === PARA_CUIDADA ? cuidada : actual} (también en el informe).
        </p>
      )}
    </div>
  );
}

// ── Componente ───────────────────────────────────────────────────────────────

// Genera los últimos N días anteriores a hoy con etiqueta legible
function diasAnteriores(n: number) {
  const meses = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (i + 1));
    const fecha = fechaLocal(d);
    const etiqueta = i === 0
      ? `Ayer · ${d.getDate()} ${meses[d.getMonth()]}`
      : `Hace ${i + 1} días · ${d.getDate()} ${meses[d.getMonth()]}`;
    return { fecha, etiqueta };
  });
}

const MARGEN_MIN = 30;

// Fondo de cada bloque de Hoy: la persona cuidada en el verde de siempre, las mías en azul suave,
// las de otro miembro del grupo en beige. Así se distinguen sin leer.
const COLOR_BLOQUE = (dueno: string) =>
  dueno === PARA_CUIDADA ? "bg-sage-100 border-sage-300" : dueno === PARA_YO ? "bg-sky-100 border-sky-300" : "bg-beige-100 border-beige-300";

export function MedicacionSection({ abierta, onAlternar, onUrgente }: PropsPlegable) {
  const { medicaciones, medicacionesRecientes, empiezanManana, tomadaHoy, todasTomadas, tomadaEn,
          agregar, editar, toggleToma, toggleTomaDia, eliminar } = useMedicacion();

  const [modalAbierto, setModalAbierto] = useState(false);
  const [correccionAbierta, setCorreccionAbierta] = useState(false);
  const [fechaElegida, setFechaElegida] = useState("");
  const ayer = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return fechaLocal(d); })();
  const [editandoId, setEditandoId]     = useState<string | null>(null);
  const [medOriginal, setMedOriginal]   = useState<Medicacion | null>(null);
  // Medicamento cuyas opciones de quitar (terminar / borrar) están abiertas
  const [opcionesQuitar, setOpcionesQuitar] = useState<string | null>(null);
  const borrado = useBorradoDiferido(eliminar);
  const [nombre, setNombre]             = useState("");
  const [horas, setHoras]               = useState<string[]>(["08:00"]);
  const [dosis, setDosis]               = useState("");
  const [duracionIdx, setDuracionIdx]   = useState(2); // 1 mes por defecto
  const [fechaFinCustom, setFechaFinCustom] = useState("");
  // De quién es (camino B): "" = la persona cuidada; «para mí» = mi nombre en el grupo o "__yo__"
  const [para, setPara] = useState(PARA_CUIDADA);

  // Nombres para los títulos: la persona cuidada (perfil de este móvil) y yo (nombre en el grupo, si lo hay).
  // Se leen al montar: localStorage no existe al compilar en el servidor.
  const [perfilNombre, setPerfilNombre] = useState("");
  const [miNombre, setMiNombre] = useState<string | null>(null);
  const [miPara, setMiPara] = useState(PARA_YO);
  useEffect(() => {
    try { setPerfilNombre((JSON.parse(localStorage.getItem("cf_perfil") ?? "null") as { nombre?: string } | null)?.nombre?.trim() ?? ""); } catch { /* sin perfil */ }
    setMiNombre(miNombreEnEsteMovil());
    setMiPara(paraMio(getSesion()?.miNombre));
  }, []);
  const cuidada = nombreCuidada(perfilNombre);
  const dueno = (m: Medicacion) => duenoDe(m.para, miNombre);

  const hoyStr = fechaLocal();

  const abrirNuevo = (paraInicial: string = PARA_CUIDADA) => {
    setEditandoId(null);
    setMedOriginal(null);
    setPara(paraInicial);
    setNombre(""); setHoras(["08:00"]); setDosis("");
    setDuracionIdx(2); setFechaFinCustom(""); setAviso("");
    setModalAbierto(true);
  };

  // La pauta que sigue a esta desde mañana (mismo nombre y dueño), si la hay
  const siguienteDe = (med: Medicacion) => med.fechaFin === hoyStr
    ? empiezanManana.find((m) => m.nombre.trim().toLowerCase() === med.nombre.trim().toLowerCase() && (m.para ?? "") === (med.para ?? ""))
    : undefined;

  const abrirEdicion = (medHoy: Medicacion) => {
    // Si ya hay pauta nueva desde mañana, se edita esa (editar la de hoy crearía otra nueva duplicada)
    const med = siguienteDe(medHoy) ?? medHoy;
    setEditandoId(med.id);
    setMedOriginal(med);
    setPara(med.para ?? PARA_CUIDADA);
    setNombre(med.nombre);
    setHoras([...med.horas]);
    setDosis(med.dosis);
    // Calcular duración aproximada para preseleccionar botón
    setDuracionIdx(-1);
    setFechaFinCustom(med.fechaFin);
    setAviso("");
    setModalAbierto(true);
  };

  // Gestión de horas en el formulario
  const addHora  = () => setHoras((h) => [...h, "08:00"]);
  const removeHora = (i: number) => setHoras((h) => h.filter((_, j) => j !== i));
  const setHora  = (i: number, v: string) =>
    setHoras((h) => h.map((x, j) => (j === i ? v : x)));

  const aplicarAtajo = (horasAtajo: string[]) => setHoras([...horasAtajo]);

  // ¿Se están cambiando las horas o la dosis de un medicamento que empezó antes de hoy?
  // La dosis también abre una pauta nueva (1-ene-2027, pedido por Fran): si se sobrescribía, el historial
  // decía «20 mg» también en los días de 10 mg y no se podían comparar las mediciones de cada dosis.
  const cambiaHoras = !!medOriginal && medOriginal.fechaInicio < hoyStr &&
    Array.from(new Set(horas)).sort().join(",") !== [...medOriginal.horas].sort().join(",");
  // Sin distinguir mayúsculas ni espacios: «10mg» → «10 mg» no es un cambio de dosis (revisión de código)
  const normDosis = (t: string | undefined) => (t ?? "").toLowerCase().replace(/\s+/g, "");
  const cambiaDosis = !!medOriginal && medOriginal.fechaInicio < hoyStr && normDosis(dosis) !== normDosis(medOriginal.dosis);
  const cambiaPauta = cambiaHoras || cambiaDosis;
  // ¿Hay tomas de hoy marcadas que no pasarían a la pauta nueva? Entonces la nueva empieza mañana
  // (si empezara hoy, esas tomas desaparecerían del historial). Con otra dosis, ninguna pasa: se dieron con la de antes.
  const tomasHoyQueSeQuitan = cambiaPauta && medOriginal
    ? medOriginal.completadasEn.filter((k) => k.startsWith(`${hoyStr}_`) && (cambiaDosis || !horas.includes(k.split("_")[1])))
    : [];
  const empiezaManana = tomasHoyQueSeQuitan.length > 0;

  // Terminar: deja de aparecer en Hoy pero conserva su historial.
  // Si hoy ya se ha marcado alguna toma, termina hoy (para no perderla); si no, ayer.
  const [errorQuitar, setErrorQuitar] = useState("");
  const terminar = async (med: Medicacion) => {
    const tomasHoy = med.completadasEn.some((k) => k.startsWith(`${hoyStr}_`));
    const ok = await editar(med.id, { ...med, fechaFin: tomasHoy || med.fechaInicio >= hoyStr ? hoyStr : ayer });
    if (!ok) { setErrorQuitar("No se ha podido guardar. Comprueba la conexión e inténtalo de nuevo."); return; }
    setErrorQuitar("");
    setOpcionesQuitar(null);
  };

  // Aviso al pulsar Guardar con datos obligatorios sin rellenar (en vez de no hacer nada)
  const [aviso, setAviso] = useState("");
  const [guardando, setGuardando] = useState(false);

  const handleGuardar = async () => {
    if (!nombre.trim()) { setAviso("Para guardar, escribe el nombre del medicamento."); return; }
    if (horas.length === 0 || horas.some((h) => !h)) { setAviso("Para guardar, revisa la hora de toma: no puede estar vacía."); return; }
    setAviso("");
    if (guardando) return;
    const horasOrdenadas = Array.from(new Set(horas)).sort();
    const fechaFin =
      duracionIdx === -1
        ? fechaFinCustom || hoyStr
        : sumarDias(hoyStr, DURACIONES[duracionIdx].dias);
    if (editandoId && fechaFin < hoyStr) { setAviso("La fecha de fin no puede ser anterior a hoy. Para dejar de darlo, usa «Quitar»."); return; }
    setGuardando(true);
    // Siempre con los datos más recientes (otro familiar pudo marcar tomas mientras se editaba)
    const actual = medicaciones.find((m) => m.id === editandoId) ?? medOriginal;
    let ok = true;
    if (editandoId && medOriginal && actual) {
      // Al editar se conserva la fecha de inicio: si no, el historial anterior desaparecería
      const datos = {
        nombre: nombre.trim(), horas: horasOrdenadas, dosis: dosis.trim(),
        fechaInicio: medOriginal.fechaInicio, fechaFin, tomasInfo: actual.tomasInfo, para,
      };
      if (cambiaPauta) {
        // Cambian las horas o la dosis de un medicamento que ya venía de antes: la pauta antigua se cierra (su historial
        // se queda con sus horas) y la nueva empieza hoy con las tomas ya marcadas hoy que coinciden.
        // Si hoy hay tomas de horas que se quitan, la antigua llega hasta hoy y la nueva empieza mañana.
        const hayQuitadas = actual.completadasEn.some((k) => k.startsWith(`${hoyStr}_`) && (cambiaDosis || !horasOrdenadas.includes(k.split("_")[1])));
        const manana = sumarDias(hoyStr, 1);
        const inicioNueva = hayQuitadas ? manana : hoyStr;
        const delDiaDeHoy = hayQuitadas ? [] : actual.completadasEn
          .filter((k) => k.startsWith(`${hoyStr}_`) && horasOrdenadas.includes(k.split("_")[1]));
        const infoHoy = Object.fromEntries(
          Object.entries(actual.tomasInfo ?? {}).filter(([k]) => delDiaDeHoy.includes(k)));
        // Primero se crea la nueva y solo si va bien se cierra la antigua (así nunca desaparece el medicamento)
        const idNuevo = await agregar({ ...datos, fechaInicio: inicioNueva, fechaFin: fechaFin < inicioNueva ? inicioNueva : fechaFin, completadasEn: delDiaDeHoy, tomasInfo: infoHoy });
        ok = idNuevo !== null;
        if (idNuevo) {
          ok = await editar(medOriginal.id, { ...actual, fechaFin: hayQuitadas ? hoyStr : ayer });
          // Si no se pudo cerrar la antigua, se retira la nueva para no dejar el medicamento duplicado al reintentar
          if (!ok) await eliminar(idNuevo);
        }
      } else {
        ok = await editar(editandoId, datos);
      }
    } else {
      ok = (await agregar({ nombre: nombre.trim(), horas: horasOrdenadas, dosis: dosis.trim(), fechaInicio: hoyStr, fechaFin, para })) !== null;
    }
    setGuardando(false);
    if (!ok) { setAviso("No se ha podido guardar. Comprueba la conexión e inténtalo de nuevo."); return; }
    setModalAbierto(false);
  };

  const visibles    = medicaciones.filter((m) => m.id !== borrado.idOculto);
  const pendientes  = visibles.filter((m) => !todasTomadas(m));
  const completadas = visibles.filter((m) =>  todasTomadas(m));

  // ── Resumen para la tarjeta plegada ──
  const ahora = useHoraActual();
  const tomas = visibles.flatMap((m) => m.horas.map((hora) => ({ med: m, hora, hecha: tomadaHoy(m, hora) })));
  const hechas = tomas.filter((t) => t.hecha).length;
  const porHacer = tomas.filter((t) => !t.hecha).sort((a, b) => a.hora.localeCompare(b.hora));
  // «Sin marcar» = han pasado más de 30 minutos desde su hora (margen para no avisar en el minuto exacto)
  const sinMarcar = ahora ? porHacer.filter((t) => aMinutos(t.hora) + MARGEN_MIN < aMinutos(ahora)) : [];
  const proxima = porHacer.find((t) => !sinMarcar.includes(t));
  // Un medicamento que empieza hoy (o una pauta cambiada hoy) puede tener horas de antes de apuntarlo:
  // se ven en rojo para marcarlas, pero no abren la tarjeta sola
  useAvisarUrgente(sinMarcar.some((t) => t.med.fechaInicio < hoyStr), onUrgente);

  // ¿Hay pastillas de más de una persona (o solo las mías)? Entonces Hoy las separa en bloques.
  // Si todo es de la persona cuidada, la tarjeta se queda exactamente como antes.
  const conBloques = medicacionesRecientes.some((m) => dueno(m) !== PARA_CUIDADA);
  const bloques = ordenDuenos(visibles.map(dueno)).map((d) => ({
    dueno: d, meds: [...pendientes, ...completadas].filter((m) => dueno(m) === d),
  }));
  // «(Carmen)», «(tuya)» detrás del nombre del medicamento en el resumen, solo si hay bloques
  const deQuien = (m: Medicacion) => {
    if (!conBloques) return "";
    const d = dueno(m);
    return d === PARA_YO ? " (tuya)" : ` (${nombreCorto(d, cuidada)})`;
  };
  // Textos de cada toma: «Dar / Dada» para la persona cuidada y «Tomar / Tomada» para las mías,
  // para que no se confunda quién se la toma. Sin bloques, los de siempre.
  const textosToma = (d: string) => !conBloques ? { hecha: "Tomado", falta: "Pendiente" }
    : d === PARA_CUIDADA ? { hecha: "Dada", falta: "Dar" }
    : d === PARA_YO ? { hecha: "Tomada", falta: "Tomar" }
    : { hecha: "Tomada", falta: "Pendiente" };

  let resumen: string;
  let tono: TonoResumen = "normal";
  if (tomas.length === 0) {
    resumen = "Sin medicación para hoy. Toca «Añadir» (+) para apuntarla.";
  } else if (sinMarcar.length > 0) {
    // Con una sola se dice cuál («Omeprazol de las 10:10»); con varias, cuántas y a qué horas
    const horasSin = Array.from(new Set(sinMarcar.map((t) => t.hora))).slice(0, 2).join(" y ");
    const cuales = sinMarcar.length === 1
      ? `${sinMarcar[0].med.nombre}${deQuien(sinMarcar[0].med)} de las ${sinMarcar[0].hora} sin marcar`
      : `${sinMarcar.length} tomas sin marcar (${horasSin}${sinMarcar.length > 2 ? "…" : ""})`;
    // Con bloques y varias sin marcar, de quién son: «1 de Carmen y 1 tuya»
    const deQuienes = conBloques && sinMarcar.length > 1
      ? `: ${ordenDuenos(sinMarcar.map((t) => dueno(t.med))).map((d) => {
          const n = sinMarcar.filter((t) => dueno(t.med) === d).length;
          return d === PARA_YO ? `${n} tuya${n > 1 ? "s" : ""}` : `${n} de ${nombreCorto(d, cuidada)}`;
        }).join(" y ")}` : "";
    resumen = tomas.length === 1 ? `⚠ ${cuales}` : `⚠ ${cuales}${deQuienes} · ${hechas} de ${tomas.length} hechas`;
    tono = "aviso";
  } else if (porHacer.length === 0) {
    resumen = tomas.length === 1 ? "✓ La toma de hoy ya está hecha" : `✓ Todas las tomas de hoy hechas (${hechas} de ${tomas.length})`;
    tono = "hecho";
  } else if (tomas.length === 1 && proxima) {
    resumen = `Hoy: ${proxima.med.nombre}${deQuien(proxima.med)} a las ${proxima.hora}`;
  } else if (conBloques && bloques.length > 1) {
    // «Carmen 2 de 3 · Tú 1 de 2 · próxima 14:00 Sintrom (Carmen)»
    const partes = bloques.map((b) => {
      const t = tomas.filter((x) => dueno(x.med) === b.dueno);
      // Con las palabras de los botones: «dadas» a la persona cuidada, «tomadas» las mías y las de otros
      return `${nombreCorto(b.dueno, cuidada)}: ${t.filter((x) => x.hecha).length} de ${t.length} ${b.dueno === PARA_CUIDADA ? "dadas" : "tomadas"}`;
    }).join(" · ");
    resumen = `${partes}${proxima ? ` · próxima ${proxima.hora} ${proxima.med.nombre}` : ""}`;
  } else {
    resumen = `${hechas} de ${tomas.length} tomas hechas${proxima ? ` · próxima ${proxima.hora} ${proxima.med.nombre}${deQuien(proxima.med)}` : ""}`;
  }

  return (
    <section>
      <CabeceraPlegable
        emoji="💊"
        titulo="Medicación"
        resumen={resumen}
        tono={tono}
        abierta={abierta}
        onAlternar={onAlternar}
        accion={<BotonAnadir color="sky" onClick={() => abrirNuevo()} etiqueta="Añadir medicamento" />}
      />

      {abierta && (medicaciones.length === 0 ? (
        <Card>
          <p className="text-gray-500 text-center font-medium py-1">
            Añádela una vez y aparecerá todos los días.
          </p>
          <p className="text-gray-400 text-sm text-center mt-1">
            No tendrás que volver a escribirla.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {bloques.map((b) => (
            <div key={b.dueno || "__cuidada__"} className={cn(conBloques && "rounded-2xl border p-2 space-y-2", conBloques && COLOR_BLOQUE(b.dueno))}>
              {conBloques && (
                <div className="flex items-center justify-between gap-2 pl-1">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-gray-700">{tituloBloque(b.dueno, cuidada)}</h3>
                  {/* Añadir desde el bloque ya viene con su persona marcada */}
                  {(b.dueno === PARA_CUIDADA || b.dueno === PARA_YO) && (
                    <button
                      onClick={() => abrirNuevo(b.dueno === PARA_YO ? miPara : PARA_CUIDADA)}
                      className="min-h-[44px] px-2 flex items-center gap-1 text-sm font-medium text-sky-700 hover:text-sky-800"
                      aria-label={b.dueno === PARA_YO ? "Añadir una pastilla mía" : `Añadir una pastilla de ${cuidada}`}
                    >
                      <Plus size={16} /> Añadir
                    </button>
                  )}
                </div>
              )}
              <div className="space-y-3">
          {b.meds.map((med) => {
            const todas = todasTomadas(med);
            const txt = textosToma(dueno(med));
            const restantes = diasRestantes(med.fechaFin);
            return (
              <Card key={med.id} className={cn(todas && "opacity-60")}>
                {/* Cabecera del medicamento */}
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <p className={cn("font-semibold text-gray-800", todas && "line-through")}>
                      {med.nombre}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap mt-0.5">
                      {med.dosis && (
                        <span className="text-sm text-gray-500">{med.dosis}</span>
                      )}
                      {siguienteDe(med) && (
                        <span className="text-xs font-medium text-sky-800 bg-sky-50 px-2 py-0.5 rounded-full">
                          Desde mañana: {siguienteDe(med)!.dosis || "sin dosis"} · {siguienteDe(med)!.horas.join(", ")}
                        </span>
                      )}
                      {restantes > 0 && (
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-sage-600 bg-sage-50 px-2 py-0.5 rounded-full">
                          <CalendarRange size={11} />
                          {restantes === 1 ? "último día" : `${restantes} días más`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-shrink-0">
                    <button
                      onClick={() => abrirEdicion(med)}
                      className="min-w-[44px] min-h-[44px] px-2 flex items-center justify-center gap-1 text-sm text-gray-600 hover:text-sage-600 transition-colors"
                      aria-label="Editar medicamento"
                    >
                      <Pencil size={15} /> Editar
                    </button>
                    <button
                      onClick={() => { setErrorQuitar(""); setOpcionesQuitar(opcionesQuitar === med.id ? null : med.id); }}
                      className="min-w-[44px] min-h-[44px] px-2 flex items-center justify-center gap-1 text-sm text-gray-600 hover:text-red-500 transition-colors"
                      aria-label="Dejar de darlo o borrar este medicamento"
                    >
                      <Trash2 size={16} /> Quitar
                    </button>
                  </div>
                </div>

                {/* Quitar: terminar el tratamiento (se guarda el historial) o borrarlo del todo */}
                {opcionesQuitar === med.id && (
                  <div className="mb-3 rounded-xl border border-beige-200 bg-beige-50 p-3 space-y-2">
                    {med.fechaInicio >= hoyStr && (
                      <p className="text-xs text-gray-500 text-center">Empezó hoy: aún no hay historial que guardar, así que solo se puede borrar.</p>
                    )}
                    {med.fechaInicio < hoyStr && (
                      <>
                        {errorQuitar && <p role="alert" className="text-sm font-medium text-red-600">{errorQuitar}</p>}
                        <Button className="w-full" onClick={() => terminar(med)}>
                          Ya no lo toma (dejar de darlo)
                        </Button>
                        <p className="text-xs text-gray-500 text-center">
                          Deja de salir en Hoy. Lo ya apuntado se guarda y lo verás en «Ver historial de medicación».
                          {med.completadasEn.some((k) => k.startsWith(`${hoyStr}_`)) ? " Como hoy ya hay tomas marcadas, saldrá hoy por última vez." : ""}
                        </p>
                      </>
                    )}
                    <Button variante="peligro" className="w-full"
                      onClick={() => { setOpcionesQuitar(null); borrado.borrar(med.id, `${med.nombre} borrado`); }}>
                      Borrar del todo{med.fechaInicio < hoyStr ? " (también lo ya apuntado)" : ""}
                    </Button>
                    <Button variante="secundario" className="w-full" onClick={() => setOpcionesQuitar(null)}>
                      Cancelar
                    </Button>
                  </div>
                )}

                {/* Una fila por hora */}
                <div className="space-y-2">
                  {med.horas.map((hora) => {
                    const tomada = tomadaHoy(med, hora);
                    // La misma regla que el aviso del resumen: así se ve dentro qué toma hizo abrir la tarjeta
                    const atrasada = !tomada && sinMarcar.some((t) => t.med.id === med.id && t.hora === hora);
                    return (
                      <button
                        key={hora}
                        onClick={() => toggleToma(med.id, hora)}
                        className={cn(
                          "w-full flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all text-left",
                          tomada
                            ? "bg-sage-100 text-sage-700"
                            : atrasada
                              ? "bg-red-50 border border-red-200 hover:bg-red-100 text-gray-800"
                              : "bg-beige-50 hover:bg-beige-100 text-gray-700"
                        )}
                      >
                        <span
                          className={cn(
                            "w-7 h-7 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-all",
                            tomada
                              ? "bg-sage-500 border-sage-500 text-white"
                              : "border-sage-300"
                          )}
                        >
                          {tomada && <Check size={14} strokeWidth={3} />}
                        </span>
                        <Clock size={14} className="text-gray-400 flex-shrink-0" />
                        <span className="font-medium text-base">{hora}</span>
                        <span className={cn("ml-auto text-right leading-tight", tomada ? "text-sage-600" : atrasada ? "text-red-700 font-semibold" : "text-gray-400")}>
                          {/* «Dar» / «Tomar» con aspecto de botón: toda la fila se puede tocar */}
                          <span className={cn("block text-sm", conBloques && !tomada && !atrasada && "px-3 py-1 rounded-lg border border-sage-400 bg-white text-sage-800 font-semibold")}>
                            {tomada ? (conBloques ? `✓ ${txt.hecha}` : txt.hecha) : atrasada ? "⚠ Sin marcar" : txt.falta}
                          </span>
                          {tomada && textoToma(med.tomasInfo?.[`${hoyStr}_${hora}`], hoyStr) && (
                            <span className="block text-xs">{textoToma(med.tomasInfo?.[`${hoyStr}_${hora}`], hoyStr)}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </Card>
            );
          })}
              </div>
            </div>
          ))}
          {/* ── Panel de corrección de días anteriores ── */}
          {medicacionesRecientes.length > 0 && (
            <div className="pt-1">
              <button
                onClick={() => setCorreccionAbierta((v) => !v)}
                className="w-full flex items-center justify-center gap-2 text-base text-amber-600 hover:text-amber-700 font-medium py-3 transition-colors"
              >
                <Clock size={16} />
                ¿Olvidaste marcar alguna toma?
                <ChevronDown
                  size={16}
                  className={cn("transition-transform", correccionAbierta && "rotate-180")}
                />
              </button>

              {correccionAbierta && (
                <div className="mt-2 space-y-4 border-t border-beige-100 pt-3">
                  {diasAnteriores(7).map(({ fecha, etiqueta }) => {
                    const medsDelDia = medicacionesRecientes.filter(
                      (m) => m.fechaInicio <= fecha && fecha <= m.fechaFin
                    );
                    if (medsDelDia.length === 0) return null;
                    return (
                      <div key={fecha}>
                        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                          {etiqueta}
                        </p>
                        <div className="space-y-1.5">
                          {medsDelDia.map((med) =>
                            med.horas.map((hora) => {
                              const tomada = tomadaEn(med, fecha, hora);
                              return (
                                <button
                                  key={`${med.id}-${hora}`}
                                  onClick={() => toggleTomaDia(med.id, fecha, hora)}
                                  className={cn(
                                    "w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all text-left text-sm",
                                    tomada
                                      ? "bg-sage-100 text-sage-700"
                                      : "bg-beige-50 hover:bg-beige-100 text-gray-600"
                                  )}
                                >
                                  <span className={cn(
                                    "w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-all",
                                    tomada
                                      ? "bg-sage-500 border-sage-500 text-white"
                                      : "border-sage-300"
                                  )}>
                                    {tomada && <Check size={12} strokeWidth={3} />}
                                  </span>
                                  <span className="flex-1 font-medium">{med.nombre}{deQuien(med)}</span>
                                  <span className="text-gray-400 flex-shrink-0">{hora}</span>
                                  <span className={cn("text-xs flex-shrink-0 text-right leading-tight", tomada ? "text-sage-600" : "text-gray-400")}>
                                    <span className="block">{tomada ? "Tomado" : "No marcado"}</span>
                                    {tomada && textoToma(med.tomasInfo?.[`${fecha}_${hora}`], fecha) && (
                                      <span className="block">{textoToma(med.tomasInfo?.[`${fecha}_${hora}`], fecha)}</span>
                                    )}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* ── Selector de fecha personalizada ── */}
                  <div className="border-t border-beige-100 pt-4 mt-2">
                    <p className="text-xs font-semibold text-gray-400 uppercase tracking-wide mb-2">
                      O elige un día concreto
                    </p>
                    <input
                      type="date"
                      max={ayer}
                      value={fechaElegida}
                      onChange={(e) => setFechaElegida(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-xl border border-beige-200 text-gray-700 focus:outline-none focus:ring-2 focus:ring-amber-300"
                    />
                    {fechaElegida && (() => {
                      const medsDelDia = medicacionesRecientes.filter(
                        (m) => m.fechaInicio <= fechaElegida && fechaElegida <= m.fechaFin
                      );
                      if (medsDelDia.length === 0) return (
                        <p className="text-sm text-gray-400 text-center mt-3 py-2">
                          No hay medicamentos registrados para ese día.
                        </p>
                      );
                      return (
                        <div className="mt-3 space-y-1.5">
                          {medsDelDia.map((med) =>
                            med.horas.map((hora) => {
                              const tomada = tomadaEn(med, fechaElegida, hora);
                              return (
                                <button
                                  key={`custom-${med.id}-${hora}`}
                                  onClick={() => toggleTomaDia(med.id, fechaElegida, hora)}
                                  className={cn(
                                    "w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all text-left text-sm",
                                    tomada ? "bg-sage-100 text-sage-700" : "bg-beige-50 hover:bg-beige-100 text-gray-600"
                                  )}
                                >
                                  <span className={cn(
                                    "w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-all",
                                    tomada ? "bg-sage-500 border-sage-500 text-white" : "border-sage-300"
                                  )}>
                                    {tomada && <Check size={12} strokeWidth={3} />}
                                  </span>
                                  <span className="flex-1 font-medium">{med.nombre}{deQuien(med)}</span>
                                  <span className="text-gray-400 flex-shrink-0">{hora}</span>
                                  <span className={cn("text-xs flex-shrink-0 text-right leading-tight", tomada ? "text-sage-600" : "text-gray-400")}>
                                    <span className="block">{tomada ? "Tomado" : "No marcado"}</span>
                                    {tomada && textoToma(med.tomasInfo?.[`${fechaElegida}_${hora}`], fechaElegida) && (
                                      <span className="block">{textoToma(med.tomasInfo?.[`${fechaElegida}_${hora}`], fechaElegida)}</span>
                                    )}
                                  </span>
                                </button>
                              );
                            })
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}

      <AvisoDeshacer texto={borrado.aviso} onDeshacer={borrado.deshacer} />

      {/* ── Modal ── */}
      <Modal
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        titulo={editandoId ? "Editar medicación" : "Añadir medicación"}
      >
        <div className="space-y-5">

          {/* ¿Para quién es? (camino B): viene marcada la persona cuidada, o «Para mí» desde «Mis pastillas» */}
          <ElegirPara
            para={para} onPara={setPara} cuidada={cuidada} miPara={miPara} miNombre={miNombre}
            texto="Se guardan aparte: en Hoy salen en su propio bloque y en el informe de cada uno."
            textoGrupo="La familia del grupo también las ve y puede marcarlas."
            original={medOriginal ? (medOriginal.para ?? PARA_CUIDADA) : undefined}
          />

          {/* Nombre */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Nombre del medicamento
            </label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => { setNombre(e.target.value); if (aviso) setAviso(""); }}
              placeholder="Ej: Donepezilo"
              aria-invalid={!!aviso && !nombre.trim() ? true : undefined}
              className={cn(
                "w-full px-4 py-3 rounded-xl border text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300",
                aviso && !nombre.trim() ? "border-red-400 bg-red-50" : "border-beige-200"
              )}
              autoFocus
            />
          </div>

          {/* Dosis */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Dosis (opcional)
            </label>
            <input
              type="text"
              value={dosis}
              onChange={(e) => setDosis(e.target.value)}
              placeholder="Ej: 5 mg"
              className="w-full px-4 py-3 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300"
            />
          </div>

          {/* Horas */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Hora(s) de toma
            </label>

            {/* Atajos rápidos */}
            <div className="flex gap-2 flex-wrap mb-3">
              {ATAJOS_HORAS.map((a) => (
                <button
                  key={a.label}
                  onClick={() => aplicarAtajo(a.horas)}
                  className="text-xs px-3 py-1.5 rounded-full border border-sage-300 text-sage-700 hover:bg-sage-50 transition-colors"
                >
                  {a.label}
                </button>
              ))}
            </div>

            {/* Lista de horas */}
            <div className="space-y-2">
              {horas.map((h, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="time"
                    value={h}
                    onChange={(e) => setHora(i, e.target.value)}
                    className="flex-1 px-4 py-3 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300"
                  />
                  {horas.length > 1 && (
                    <button
                      onClick={() => removeHora(i)}
                      className="p-2 text-gray-400 hover:text-red-400 transition-colors"
                      aria-label="Quitar esta hora"
                    >
                      <X size={18} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <button
              onClick={addHora}
              className="mt-2 flex items-center gap-1.5 text-sm text-sage-600 hover:text-sage-700 font-medium"
            >
              <Plus size={15} /> Añadir otra hora
            </button>
          </div>

          {cambiaPauta && (
            <p className="text-sm text-sky-800 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2 -mt-2">
              {cambiaDosis
                ? (empiezaManana
                  ? "Hoy ya has marcado tomas con la dosis de antes, así que la dosis nueva empezará mañana. Los días anteriores seguirán con la dosis de antes, para poder comparar."
                  : "La dosis nueva empieza hoy. Los días anteriores seguirán con la dosis de antes, para poder comparar las mediciones de cada dosis.")
                : empiezaManana
                ? "Hoy ya has marcado tomas con el horario de antes, así que el horario nuevo empezará mañana. Hoy y los días anteriores no cambian."
                : "El horario nuevo empieza hoy. Lo apuntado en días anteriores no cambia. Las tomas de hoy con la misma hora se mantienen."}
            </p>
          )}

          {/* Duración */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              ¿Durante cuánto tiempo?
            </label>
            {medOriginal && (
              <p className="text-xs text-gray-500 -mt-1 mb-2">
                Ahora termina el {medOriginal.fechaFin.split("-").reverse().join("/")}. Si eliges una duración, cuenta desde hoy.
              </p>
            )}
            <div className="grid grid-cols-4 gap-2">
              {DURACIONES.map((d, i) => (
                <button
                  key={i}
                  onClick={() => setDuracionIdx(i)}
                  className={cn(
                    "py-2.5 rounded-xl text-sm font-medium transition-all border",
                    duracionIdx === i
                      ? "bg-sage-500 text-white border-sage-500"
                      : "border-beige-200 text-gray-600 hover:bg-beige-100"
                  )}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <div className="mt-2">
              <button
                onClick={() => setDuracionIdx(-1)}
                className={cn(
                  "w-full py-2.5 rounded-xl text-sm font-medium transition-all border",
                  duracionIdx === -1
                    ? "bg-sage-500 text-white border-sage-500"
                    : "border-beige-200 text-gray-600 hover:bg-beige-100"
                )}
              >
                Elegir fecha de fin
              </button>
              {duracionIdx === -1 && (
                <input
                  type="date"
                  value={fechaFinCustom}
                  min={hoyStr}
                  onChange={(e) => setFechaFinCustom(e.target.value)}
                  className="mt-2 w-full px-4 py-3 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300"
                />
              )}
            </div>
          </div>

          {aviso && (
            <p role="alert" className="text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl py-2 pl-3 pr-16">
              {aviso}
            </p>
          )}

          {/* Acciones */}
          <div className="flex gap-3 pt-1">
            <Button
              variante="secundario"
              className="flex-1"
              onClick={() => setModalAbierto(false)}
            >
              Cancelar
            </Button>
            <Button className="flex-1" onClick={handleGuardar} disabled={guardando}>
              Guardar
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
