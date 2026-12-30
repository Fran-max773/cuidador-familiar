"use client";
import { useState, useEffect, useMemo, useRef, Children } from "react";
import { Printer, Pill, ClipboardList, CalendarDays, Check, X, List, LayoutGrid, ChevronDown, ChevronLeft, ChevronRight, BookOpen, Activity } from "lucide-react";
import { SeccionDiario } from "@/components/diario/SeccionDiario";
import Link from "next/link";
import { getSesion } from "@/hooks/useGrupo";
import { useMediciones } from "@/hooks/useMediciones";
import { TIPOS_MEDICION, formatearValor } from "@/lib/mediciones";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { textoToma, aplicarInfo, guardarInfoToma } from "@/lib/tomas";
import { ModalMedicion } from "@/components/mediciones/ModalMedicion";
import { MarcaAviso } from "@/components/mediciones/MarcaAviso";
import { usePersonasMediciones } from "@/hooks/usePersonasMediciones";
import { claveDe } from "@/lib/personasMedicion";
import { sufijoDueno, miNombreEnEsteMovil } from "@/lib/paraQuien";
import type { Medicacion, Tarea, Cita, Medicion } from "@/types";

// ── Tipos ─────────────────────────────────────────────────────────────────────
type Tab = "tareas" | "medicacion" | "citas" | "mediciones" | "diario";
// Pestañas con calendario (el Diario no tiene)
type TabCal = Exclude<Tab, "diario">;

const PERIODOS = [
  { label: "1 mes",   meses: 1  },
  { label: "3 meses", meses: 3  },
  { label: "6 meses", meses: 6  },
  { label: "1 año",   meses: 12 },
];

// ── Helpers de fecha (en hora local, sin toISOString, que desplaza a UTC) ─────
const pad2 = (n: number) => String(n).padStart(2, "0");

function hoyLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function mesActual(): string {
  return hoyLocal().slice(0, 7);
}

function sumarMeses(ym: string, n: number): string {
  const [a, m] = ym.split("-").map(Number);
  const d = new Date(a, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function ultimoDiaMes(ym: string): string {
  const [a, m] = ym.split("-").map(Number);
  return `${ym}-${pad2(new Date(a, m, 0).getDate())}`;
}

function etiquetaVentana(mesIni: string, mesFin: string): string {
  if (mesIni === mesFin) return mesLabel(mesFin);
  const [aI] = mesIni.split("-");
  const [aF] = mesFin.split("-");
  const nombreIni = mesLabel(mesIni).split(" ")[0];
  return aI === aF ? `${nombreIni} – ${mesLabel(mesFin)}` : `${nombreIni} ${aI} – ${mesLabel(mesFin)}`;
}

function mesLabel(mesStr: string) {
  const [año, mes] = mesStr.split("-");
  const nombres = ["Enero","Febrero","Marzo","Abril","Mayo","Junio",
                   "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  return `${nombres[parseInt(mes) - 1]} ${año}`;
}

function diaCorto(fecha: string) {
  const [, m, d] = fecha.split("-");
  return `${d}/${m}`;
}

function getDiasEnRango(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  const cur = new Date(desde + "T00:00:00");
  const fin = new Date(hasta + "T00:00:00");
  while (cur <= fin) {
    dias.push(`${cur.getFullYear()}-${pad2(cur.getMonth() + 1)}-${pad2(cur.getDate())}`);
    cur.setDate(cur.getDate() + 1);
  }
  return dias;
}

function agruparPorMes<T extends { fecha: string }>(items: T[]): [string, T[]][] {
  const mapa: Record<string, T[]> = {};
  for (const item of items) {
    const mes = item.fecha.slice(0, 7);
    (mapa[mes] ??= []).push(item);
  }
  return Object.entries(mapa).sort((a, b) => b[0].localeCompare(a[0]));
}

// ── Mapeo Supabase → TypeScript ───────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromDbTarea = (r: any): Tarea => ({
  id: r.id, texto: r.texto, completada: r.completada, fecha: r.fecha,
  prioridad: r.prioridad ?? "normal",
  completadaPor: r.completada_por ?? "", asignadaA: r.asignada_a ?? "",
  creadaPor: r.creada_por ?? "", descartada: r.descartada ?? false,
});

// Todo lo pasado se puede corregir (si no, lo antiguo quedaba atascado para siempre).
// Lo de hace más de 60 días se avisa, porque puede estar ya impreso para el médico.
const DIAS_AVISO = 60;
function limiteAviso(): string {
  const d = new Date(); d.setDate(d.getDate() - DIAS_AVISO);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
const esEditable = (fecha: string) => fecha <= hoyLocal();
const esAntigua = (fecha: string) => fecha < limiteAviso();
const MSG_ERROR = "No se ha podido guardar el último cambio. Comprueba la conexión y recarga la página.";
const AVISO_ANTIGUA = "Es de hace más de 60 días: puede que ya lo hayas imprimido o enseñado al médico.";

// Guarda en localStorage (modo sin grupo) aplicando un cambio a la lista
function cambiarLocal<T>(clave: string, fn: (lista: T[]) => T[]) {
  const lista: T[] = JSON.parse(localStorage.getItem(clave) ?? "[]");
  localStorage.setItem(clave, JSON.stringify(fn(lista)));
}

function ConfirmacionInline({ texto, onSi, onNo }: { texto: string; onSi: () => void; onNo: () => void }) {
  return (
    <div className="flex items-center justify-end gap-2 flex-wrap py-1.5 print:hidden">
      <span className="text-sm text-gray-600">{texto}</span>
      <button onClick={onNo} className="min-h-[44px] px-3 rounded-xl border border-beige-200 bg-beige-100 text-gray-700 text-sm">
        No
      </button>
      <button onClick={onSi} className="min-h-[44px] px-3 rounded-xl bg-sage-500 text-white text-sm font-medium">
        Sí
      </button>
    </div>
  );
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromDbCita = (r: any): Cita => ({
  id: r.id, tipo: r.tipo, titulo: r.titulo, fecha: r.fecha,
  hora: r.hora, lugar: r.lugar ?? "", notas: r.notas ?? "",
  realizada: r.realizada ?? false, para: r.para ?? "",
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromDbMed = (r: any): Medicacion => ({
  id: r.id, nombre: r.nombre, horas: r.horas ?? [], dosis: r.dosis ?? "",
  fechaInicio: r.fecha_inicio, fechaFin: r.fecha_fin, completadasEn: r.completadas_en ?? [],
  tomasInfo: r.tomas_info ?? {}, para: r.para ?? "",
});

// ── Sección Medicación ────────────────────────────────────────────────────────
interface ResumenMed {
  med: Medicacion;
  meses: [string, string[]][];   // [YYYY-MM, días] del más reciente al más antiguo
  tomadas: number;
  esperadas: number;
  pct: number;
}

// Solo cuenta días ya pasados (o hoy): los futuros no se pueden haber tomado aún
function resumirMedicacion(med: Medicacion, desde: string, hasta: string, hoy: string): ResumenMed | null {
  const inicio = med.fechaInicio > desde ? med.fechaInicio : desde;
  const finRango = hasta < hoy ? hasta : hoy;
  const fin = med.fechaFin < finRango ? med.fechaFin : finRango;
  if (inicio > fin) return null;

  const dias = getDiasEnRango(inicio, fin);
  const diasSet = new Set(dias);
  const porMes: Record<string, string[]> = {};
  for (const d of dias) (porMes[d.slice(0, 7)] ??= []).push(d);

  const esperadas = dias.length * med.horas.length;
  const tomadas = med.completadasEn.filter((k) => diasSet.has(k.split("_")[0])).length;
  return {
    med,
    meses: Object.entries(porMes).sort((a, b) => b[0].localeCompare(a[0])),
    tomadas, esperadas,
    pct: esperadas ? Math.round((tomadas / esperadas) * 100) : 0,
  };
}

function colorPct(pct: number) {
  return pct >= 80 ? "bg-sage-100 text-sage-700" : pct >= 50 ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-600";
}

type ToggleToma = (medId: string, clave: string, tomar: boolean) => void;

function MesMedicacion({ med, mes, dias, abiertoInicial, onToggleToma }: {
  med: Medicacion; mes: string; dias: string[]; abiertoInicial: boolean; onToggleToma: ToggleToma;
}) {
  const [abierto, setAbierto] = useState(abiertoInicial);
  const [pendiente, setPendiente] = useState<string | null>(null); // clave "fecha_hora" a confirmar
  const tomaSet = new Set(med.completadasEn);
  const diasSet = new Set(dias);
  const tomadas = med.completadasEn.filter((k) => diasSet.has(k.split("_")[0])).length;
  const esperadas = dias.length * med.horas.length;

  return (
    <div className="print-month border-t border-gray-100 first:border-t-0">
      <button
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 py-2 text-left"
      >
        <span className="text-sm font-semibold text-gray-600">{mesLabel(mes)}</span>
        <span className="flex items-center gap-2 text-xs text-gray-500">
          {tomadas}/{esperadas} tomas
          <ChevronDown size={16} className={cn("transition-transform print:hidden", abierto && "rotate-180")} />
        </span>
      </button>
      {/* Plegado en pantalla, pero siempre visible al imprimir */}
      <div className={cn("space-y-1 pb-3", !abierto && "hidden print:block")}>
        {[...dias].reverse().map((dia) => {
          const editable = esEditable(dia);
          const clavePendiente = pendiente?.startsWith(`${dia}_`) ? pendiente : null;
          return (
            <div key={dia}>
              <div className="flex items-center gap-3 text-sm">
                <span className="w-12 text-gray-400 text-xs flex-shrink-0">{diaCorto(dia)}</span>
                <div className="flex gap-2 flex-wrap">
                  {med.horas.map((hora) => {
                    const clave = `${dia}_${hora}`;
                    const tomada = tomaSet.has(clave);
                    const clase = cn(
                      "inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full",
                      tomada ? "bg-sage-100 text-sage-700" : "bg-red-50 text-red-500",
                      pendiente === clave && "ring-2 ring-sage-400"
                    );
                    const detalle = tomada ? textoToma(med.tomasInfo?.[clave], dia) : "";
                    const contenido = <>{tomada ? <Check size={10} /> : <X size={10} />}{hora}{detalle && <span className="text-sage-500">· {detalle}</span>}</>;
                    return editable ? (
                      <button
                        key={hora}
                        onClick={() => setPendiente(pendiente === clave ? null : clave)}
                        className="min-h-[36px] flex items-center"
                        aria-label={`${tomada ? "Desmarcar" : "Marcar como tomada"} la toma de las ${hora} del ${diaCorto(dia)}`}
                      >
                        <span className={clase}>{contenido}</span>
                      </button>
                    ) : (
                      <span key={hora} className={clase}>{contenido}</span>
                    );
                  })}
                </div>
              </div>
              {clavePendiente && (
                <ConfirmacionInline
                  texto={(tomaSet.has(clavePendiente)
                    ? `¿Desmarcar la toma de las ${clavePendiente.split("_")[1]}?`
                    : `¿Marcar como tomada la de las ${clavePendiente.split("_")[1]}?`)
                    + (esAntigua(dia) ? ` ${AVISO_ANTIGUA}` : "")}
                  onNo={() => setPendiente(null)}
                  onSi={() => { onToggleToma(med.id, clavePendiente, !tomaSet.has(clavePendiente)); setPendiente(null); }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TarjetaMedicamento({ resumen, abiertoInicial, onToggleToma }: {
  resumen: ResumenMed; abiertoInicial: boolean; onToggleToma: ToggleToma;
}) {
  const [abierto, setAbierto] = useState(abiertoInicial);
  const { med, meses, tomadas, esperadas, pct } = resumen;

  return (
    <div className="print-section bg-white rounded-2xl border border-beige-200 overflow-hidden">
      <button
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="w-full min-h-[44px] flex items-center gap-3 px-4 py-3 text-left hover:bg-beige-50 transition-colors"
      >
        <div className="flex-1 min-w-0">
          <p className="font-bold text-gray-800 truncate">
            {med.nombre}{sufijoDueno(med.para, miNombreEnEsteMovil())}{med.dosis ? ` — ${med.dosis}` : ""}
          </p>
          <p className="text-xs text-gray-500">
            Horario: {med.horas.join(", ")} · {tomadas}/{esperadas} tomas
            {" · "}{med.fechaFin < hoyLocal()
              ? `del ${diaCorto(med.fechaInicio)} al ${diaCorto(med.fechaFin)}`
              : `desde el ${diaCorto(med.fechaInicio)}`}
          </p>
        </div>
        <span className={cn("text-sm font-bold px-3 py-1 rounded-full flex-shrink-0", colorPct(pct))}>
          {pct}%
        </span>
        <ChevronDown size={20} className={cn("text-gray-400 flex-shrink-0 transition-transform print:hidden", abierto && "rotate-180")} />
      </button>
      <div className={cn("px-4 pb-1", !abierto && "hidden print:block")}>
        {meses.map(([mes, dias], i) => (
          <MesMedicacion key={mes} med={med} mes={mes} dias={dias} abiertoInicial={i === 0} onToggleToma={onToggleToma} />
        ))}
      </div>
    </div>
  );
}

function SeccionMedicacion({ meds, desde, hasta, onToggleToma }: {
  meds: Medicacion[]; desde: string; hasta: string; onToggleToma: ToggleToma;
}) {
  const hoy = hoyLocal();
  const resumenes = meds
    .map((m) => resumirMedicacion(m, desde, hasta, hoy))
    .filter((r): r is ResumenMed => r !== null);

  if (!resumenes.length) {
    return <p className="text-gray-400 text-center py-8">No hay tomas de medicación en este período.</p>;
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500 print:hidden">
        {resumenes.length === 1
          ? "Toca un mes para ver el detalle día a día."
          : `${resumenes.length} medicamentos. Toca uno para ver el detalle día a día.`}
        {" "}¿Olvidaste anotar una toma? Tócala para corregirla.
      </p>
      {resumenes.map((r) => (
        // key con el rango: al cambiar de período, los acordeones vuelven a su estado inicial
        <TarjetaMedicamento key={`${r.med.id}-${desde}-${hasta}`} resumen={r}
          abiertoInicial={resumenes.length === 1} onToggleToma={onToggleToma} />
      ))}
    </div>
  );
}

// ── Mes plegable (Tareas y Citas): plegado en pantalla, siempre visible al imprimir ──
function MesPlegable({ titulo, resumen, abiertoInicial, children }: {
  titulo: string; resumen: string; abiertoInicial: boolean; children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(abiertoInicial);
  return (
    <div className="print-month bg-white rounded-2xl border border-beige-200 overflow-hidden">
      <button
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        className="w-full min-h-[44px] flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-beige-50 transition-colors"
      >
        <span className="font-semibold text-gray-800">{titulo}</span>
        <span className="flex items-center gap-2 text-xs text-gray-500">
          {resumen}
          <ChevronDown size={18} className={cn("text-gray-400 transition-transform print:hidden", abierto && "rotate-180")} />
        </span>
      </button>
      <div className={cn("px-4 pb-4", !abierto && "hidden print:block")}>{children}</div>
    </div>
  );
}

// ── Sección Tareas ────────────────────────────────────────────────────────────
type MarcarTarea = (t: Tarea, completada: boolean) => void;
interface AccionesTarea {
  onMarcar: MarcarTarea;
  onDescartar: (t: Tarea, descartada: boolean) => void;
  onEditarTexto: (t: Tarea, texto: string) => void;
  onBorrar: (t: Tarea) => void;
}

function BotonOpcion({ onClick, children, peligro }: { onClick: () => void; children: React.ReactNode; peligro?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "min-h-[44px] px-3 rounded-xl border text-sm font-medium",
        peligro ? "border-red-200 bg-red-50 text-red-700" : "border-beige-200 bg-white text-gray-700"
      )}
    >
      {children}
    </button>
  );
}

// grande: en el panel del día del calendario (sin columna de fecha, letra más grande)
function FilaTareaHistorial({ t, acciones, grande }: { t: Tarea; acciones: AccionesTarea; grande?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<"editar" | "borrar" | null>(null);
  const [texto, setTexto] = useState(t.texto);
  const editable = esEditable(t.fecha);
  const cerrar = () => { setAbierto(false); setModo(null); };

  return (
    <div>
      <div className={cn("flex items-center gap-3", grande ? "text-[17px]" : "text-sm")}>
        {!grande && <span className="w-12 text-gray-400 text-xs flex-shrink-0">{diaCorto(t.fecha)}</span>}
        <span className={cn(
          "w-5 h-5 rounded-full flex-shrink-0 flex items-center justify-center",
          t.completada ? "bg-sage-500 text-white" : "border-2 border-gray-200"
        )}>
          {t.completada && <Check size={11} strokeWidth={3} />}
        </span>
        <div className="flex-1 py-1">
          <span className={cn("text-gray-800", (t.completada || t.descartada) && "line-through text-gray-400")}>
            {t.texto}
          </span>
          {t.completada && t.completadaPor && (
            <span className="text-xs text-sage-500 ml-2">({t.completadaPor})</span>
          )}
          {!t.completada && t.descartada && (
            <span className="text-xs text-gray-400 ml-2">(descartada)</span>
          )}
        </div>
        {editable && (
          <button
            onClick={() => { setAbierto((a) => !a); setModo(null); setTexto(t.texto); }}
            aria-expanded={abierto}
            className={cn("min-h-[44px] px-3 text-sm font-medium print:hidden flex-shrink-0",
              grande ? "rounded-xl border border-gray-400 bg-white text-gray-800" : "text-gray-600 hover:text-sage-600")}
          >
            {grande ? "Corregir" : "Opciones"}
          </button>
        )}
      </div>
      {abierto && editable && (
        <div className={cn(grande ? "mt-1" : "ml-12", "mb-2 rounded-xl border border-beige-200 bg-beige-50 p-3 space-y-2 print:hidden")}>
          {esAntigua(t.fecha) && <p className="text-xs text-amber-700">{AVISO_ANTIGUA}</p>}
          {modo === null && (
            <div className="grid grid-cols-2 gap-2">
              <BotonOpcion onClick={() => { acciones.onMarcar(t, !t.completada); cerrar(); }}>
                {t.completada ? "Desmarcar (no se hizo)" : "Marcar como hecha"}
              </BotonOpcion>
              {!t.completada && (
                <BotonOpcion onClick={() => { acciones.onDescartar(t, !t.descartada); cerrar(); }}>
                  {t.descartada ? "Recuperar (vuelve a pendiente)" : "Descartar (ya no hace falta)"}
                </BotonOpcion>
              )}
              <BotonOpcion onClick={() => setModo("editar")}>Editar texto</BotonOpcion>
              <BotonOpcion peligro onClick={() => setModo("borrar")}>Borrar</BotonOpcion>
              <BotonOpcion onClick={cerrar}>Cerrar</BotonOpcion>
            </div>
          )}
          {modo === "editar" && (
            <div className="space-y-2">
              <input
                type="text"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300"
              />
              <div className="flex gap-2 justify-end">
                <BotonOpcion onClick={() => setModo(null)}>Cancelar</BotonOpcion>
                <BotonOpcion onClick={() => { if (texto.trim()) { acciones.onEditarTexto(t, texto.trim()); cerrar(); } }}>Guardar</BotonOpcion>
              </div>
            </div>
          )}
          {modo === "borrar" && (
            <ConfirmacionInline
              texto="¿Borrar esta tarea para siempre? No se puede deshacer."
              onNo={() => setModo(null)}
              onSi={() => { acciones.onBorrar(t); cerrar(); }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function SeccionTareas({ tareas, claveRango, acciones, onDescartarAntes }: {
  tareas: Tarea[]; claveRango: string; acciones: AccionesTarea; onDescartarAntes: (ids: string[]) => void;
}) {
  const [limpiando, setLimpiando] = useState(false);
  const [fechaLimite, setFechaLimite] = useState(hoyLocal());
  const [confirmar, setConfirmar] = useState(false);
  if (!tareas.length) return <p className="text-gray-400 text-center py-8">No hay tareas en este período.</p>;

  const meses = agruparPorMes([...tareas].sort((a,b) => b.fecha.localeCompare(a.fecha)));
  const completadas = tareas.filter(t => t.completada).length;
  const descartadas = tareas.filter(t => !t.completada && t.descartada).length;
  const pendientes = tareas.length - completadas - descartadas;
  const aDescartar = tareas.filter((t) => !t.completada && !t.descartada && t.fecha < fechaLimite);

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        {completadas} completadas · {pendientes} pendientes{descartadas ? ` · ${descartadas} descartadas` : ""} · {tareas.length} total
      </p>
      <p className="text-sm text-gray-600 print:hidden">
        ¿Algo mal apuntado? Toca «Opciones» en cada tarea para marcarla, descartarla, cambiar el texto o borrarla.
      </p>
      {meses.map(([mes, items], i) => (
        <MesPlegable
          key={`${mes}-${claveRango}`}
          titulo={mesLabel(mes)}
          resumen={`${items.filter(t => t.completada).length}/${items.length} completadas`}
          abiertoInicial={i === 0}
        >
          <div className="space-y-0.5">
            {items.map((t) => <FilaTareaHistorial key={t.id} t={t} acciones={acciones} />)}
          </div>
        </MesPlegable>
      ))}
      {pendientes > 0 && (
        <div className="print:hidden">
          {!limpiando ? (
            <button
              onClick={() => setLimpiando(true)}
              className="min-h-[44px] text-sm font-medium text-sage-700 underline"
            >
              Marcar como descartadas las pendientes antiguas (no se borran)…
            </button>
          ) : (
            <div className="rounded-xl border border-beige-200 bg-beige-50 p-3 space-y-2">
              <label className="block text-sm text-gray-700">
                Descartar las pendientes de antes del:
                <input
                  type="date"
                  value={fechaLimite}
                  max={hoyLocal()}
                  onChange={(e) => { setFechaLimite(e.target.value); setConfirmar(false); }}
                  className="mt-1 w-full px-3 py-2.5 rounded-xl border border-beige-200 text-gray-800"
                />
              </label>
              <p className="text-sm text-gray-600">
                {aDescartar.length === 0
                  ? "No hay tareas pendientes anteriores a esa fecha en este período."
                  : `Se descartarán ${aDescartar.length} ${aDescartar.length === 1 ? "tarea" : "tareas"} (no se borran: quedan como «descartadas» y se pueden recuperar una a una).`}
              </p>
              {confirmar && aDescartar.length > 0 ? (
                <ConfirmacionInline
                  texto={`¿Descartar ${aDescartar.length}?`}
                  onNo={() => setConfirmar(false)}
                  onSi={() => { onDescartarAntes(aDescartar.map((t) => t.id)); setConfirmar(false); setLimpiando(false); }}
                />
              ) : (
                <div className="flex gap-2 justify-end">
                  <BotonOpcion onClick={() => { setLimpiando(false); setConfirmar(false); }}>Cancelar</BotonOpcion>
                  {aDescartar.length > 0 && <BotonOpcion onClick={() => setConfirmar(true)}>Descartar</BotonOpcion>}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Sección Citas ─────────────────────────────────────────────────────────────
const TIPOS_LABEL: Record<string, string> = {
  medico: "Médico", hospital: "Hospital", analisis: "Análisis", otro: "Otro"
};
const TIPOS_COLOR: Record<string, string> = {
  medico: "bg-blue-100 text-blue-700", hospital: "bg-purple-100 text-purple-700",
  analisis: "bg-amber-100 text-amber-700", otro: "bg-gray-100 text-gray-600",
};

interface AccionesCita {
  onRealizada: (c: Cita, realizada: boolean) => void;
  onEditar: (c: Cita, datos: Pick<Cita, "titulo" | "fecha" | "hora" | "lugar" | "notas">) => void;
  onBorrar: (c: Cita) => void;
}

function CampoTexto({ etiqueta, valor, onCambio, tipo = "text" }: {
  etiqueta: string; valor: string; onCambio: (v: string) => void; tipo?: string;
}) {
  return (
    <label className="block text-xs text-gray-600">
      {etiqueta}
      <input
        type={tipo}
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        className="mt-0.5 w-full px-3 py-2.5 rounded-xl border border-beige-200 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300"
      />
    </label>
  );
}

function FilaCitaHistorial({ c, hoy, acciones, grande }: { c: Cita; hoy: string; acciones: AccionesCita; grande?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<"editar" | "borrar" | null>(null);
  const [form, setForm] = useState({ titulo: c.titulo, fecha: c.fecha, hora: c.hora, lugar: c.lugar ?? "", notas: c.notas ?? "" });
  const esPasadaOHoy = c.fecha <= hoy;
  const esFutura = c.fecha > hoy;
  const cerrar = () => { setAbierto(false); setModo(null); };

  return (
    <div className={cn(grande ? "text-[17px]" : "text-sm", c.realizada && "opacity-70")}>
      <div className="flex items-start gap-3">
        {!grande && <span className="w-12 text-gray-400 text-xs flex-shrink-0 pt-1">{diaCorto(c.fecha)}</span>}
        <div className="flex-1">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", TIPOS_COLOR[c.tipo])}>
              {TIPOS_LABEL[c.tipo]}
            </span>
            {c.realizada && (
              <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-green-100 text-green-700">✓ Realizada</span>
            )}
            {!c.realizada && esPasadaOHoy && (
              <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-red-100 text-red-700">Pendiente</span>
            )}
            {!c.realizada && esFutura && (
              <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-sky-100 text-sky-700">Próxima</span>
            )}
          </div>
          <p className="font-medium text-gray-800">{c.titulo}{sufijoDueno(c.para, miNombreEnEsteMovil())}</p>
          <p className={cn("text-gray-600", grande ? "text-base" : "text-xs")}>{c.hora}{c.lugar ? ` · ${c.lugar}` : ""}</p>
          {c.notas && <p className={cn("text-gray-500 italic mt-0.5", grande ? "text-base" : "text-xs")}>{c.notas}</p>}
        </div>
        <button
          onClick={() => { setAbierto((a) => !a); setModo(null); }}
          aria-expanded={abierto}
          className={cn("min-h-[44px] px-3 text-sm font-medium print:hidden flex-shrink-0",
            grande ? "rounded-xl border border-gray-400 bg-white text-gray-800" : "text-gray-600 hover:text-sage-600")}
        >
          {grande ? "Corregir" : "Opciones"}
        </button>
      </div>
      {abierto && (
        <div className={cn(!grande && "ml-12", "mt-1 rounded-xl border border-beige-200 bg-beige-50 p-3 space-y-2 print:hidden")}>
          {esAntigua(c.fecha) && <p className="text-xs text-amber-700">{AVISO_ANTIGUA}</p>}
          {modo === null && (
            <div className="grid grid-cols-2 gap-2">
              <BotonOpcion onClick={() => { acciones.onRealizada(c, !c.realizada); cerrar(); }}>
                {c.realizada ? "Quitar «realizada»" : "Marcar como realizada"}
              </BotonOpcion>
              <BotonOpcion onClick={() => { setForm({ titulo: c.titulo, fecha: c.fecha, hora: c.hora, lugar: c.lugar ?? "", notas: c.notas ?? "" }); setModo("editar"); }}>
                Editar
              </BotonOpcion>
              <BotonOpcion peligro onClick={() => setModo("borrar")}>Borrar</BotonOpcion>
              <BotonOpcion onClick={cerrar}>Cerrar</BotonOpcion>
            </div>
          )}
          {modo === "editar" && (
            <div className="space-y-2">
              <CampoTexto etiqueta="Descripción" valor={form.titulo} onCambio={(v) => setForm((f) => ({ ...f, titulo: v }))} />
              <div className="grid grid-cols-2 gap-2">
                <CampoTexto etiqueta="Fecha" tipo="date" valor={form.fecha} onCambio={(v) => setForm((f) => ({ ...f, fecha: v }))} />
                <CampoTexto etiqueta="Hora" tipo="time" valor={form.hora} onCambio={(v) => setForm((f) => ({ ...f, hora: v }))} />
              </div>
              <CampoTexto etiqueta="Lugar" valor={form.lugar} onCambio={(v) => setForm((f) => ({ ...f, lugar: v }))} />
              <CampoTexto etiqueta="Notas" valor={form.notas} onCambio={(v) => setForm((f) => ({ ...f, notas: v }))} />
              <div className="flex gap-2 justify-end">
                <BotonOpcion onClick={() => setModo(null)}>Cancelar</BotonOpcion>
                <BotonOpcion onClick={() => {
                  if (!form.titulo.trim() || !form.fecha) return;
                  acciones.onEditar(c, { ...form, titulo: form.titulo.trim() });
                  cerrar();
                }}>Guardar</BotonOpcion>
              </div>
            </div>
          )}
          {modo === "borrar" && (
            <ConfirmacionInline
              texto="¿Borrar esta cita para siempre? No se puede deshacer."
              onNo={() => setModo(null)}
              onSi={() => { acciones.onBorrar(c); cerrar(); }}
            />
          )}
        </div>
      )}
    </div>
  );
}

function SeccionCitas({ citas, claveRango, acciones }: { citas: Cita[]; claveRango: string; acciones: AccionesCita }) {
  const hoy = hoyLocal();
  if (!citas.length) return <p className="text-gray-400 text-center py-8">No hay citas en este período.</p>;

  const meses = agruparPorMes([...citas].sort((a,b) => b.fecha.localeCompare(a.fecha)));
  const realizadas = citas.filter(c => c.realizada).length;
  const proximas   = citas.filter(c => c.fecha > hoy && !c.realizada).length;
  const pendientes = citas.filter(c => c.fecha <= hoy && !c.realizada).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">
        {proximas} próximas · {realizadas} realizadas · {pendientes > 0 ? `${pendientes} sin confirmar · ` : ""}{citas.length} total
      </p>
      <p className="text-sm text-gray-600 print:hidden">
        Toca «Opciones» en cada cita para marcarla como realizada, cambiarla o borrarla.
      </p>
      {meses.map(([mes, items], i) => (
        <MesPlegable
          key={`${mes}-${claveRango}`}
          titulo={mesLabel(mes)}
          resumen={`${items.length} ${items.length === 1 ? "cita" : "citas"}`}
          abiertoInicial={i === 0}
        >
          <div className="space-y-2">
            {items.map((c) => <FilaCitaHistorial key={c.id} c={c} hoy={hoy} acciones={acciones} />)}
          </div>
        </MesPlegable>
      ))}
    </div>
  );
}

// ── Sección Mediciones (28-dic-2026, pedido por Fran) ─────────────────────────
// Solo lectura: corregir o borrar se hace en /mediciones, que ya tiene su formulario.
type AccionesMedicion = { corregir: (m: Medicion) => void; borrar: (id: string) => void; claveDe?: (m: Medicion) => string };

function FilaMedicionHistorial({ m, conPersona, grande, acciones }: { m: Medicion; conPersona: boolean; grande?: boolean; acciones?: AccionesMedicion }) {
  const cfg = TIPOS_MEDICION[m.tipo];
  const [confirmando, setConfirmando] = useState(false);
  return (
    <div className="space-y-1.5">
    <div className={cn("flex items-start gap-3", grande ? "text-[17px]" : "text-sm")}>
      {!grande && <span className="w-12 text-gray-600 text-sm flex-shrink-0">{diaCorto(m.fecha)}</span>}
      <span className={cn("text-gray-600 flex-shrink-0", grande ? "w-14" : "w-12 text-sm")}>{m.hora}</span>
      <div className="flex-1 min-w-0">
        <p className="text-gray-800">
          <span aria-hidden>{cfg.emoji} </span>{cfg.corta}: <b>{formatearValor(m)}</b> <span className="text-gray-500">{cfg.unidad}</span>
          {" "}<MarcaAviso medicion={m} clave={acciones?.claveDe?.(m)} />
          {conPersona && m.persona && <span className="text-gray-600"> · {m.persona}</span>}
        </p>
        {m.notas && <p className={cn("text-gray-600 italic", grande ? "text-base" : "text-sm")}>{m.notas}</p>}
        {m.privada && <p className="text-xs text-gray-600 print:hidden">🔒 Solo en este móvil (el grupo no la ve)</p>}
      </div>
    </div>
    {acciones && !confirmando && (
      <div className="flex justify-between gap-2 print:hidden">
        <button onClick={() => acciones.corregir(m)} aria-label={`Corregir ${cfg.corta} ${formatearValor(m)}`}
          className="min-h-[44px] px-3 rounded-xl border border-gray-400 bg-white text-gray-800 text-sm font-medium">✏️ Corregir</button>
        <button onClick={() => setConfirmando(true)} aria-label={`Borrar ${cfg.corta} ${formatearValor(m)}`}
          className="min-h-[44px] px-3 rounded-xl border border-red-300 bg-white text-red-700 text-sm font-medium">🗑️ Borrar</button>
      </div>
    )}
    {acciones && confirmando && (
      <div className="flex flex-wrap items-center justify-end gap-2 print:hidden">
        <span role="alert" className={cn("text-gray-700", grande ? "text-base" : "text-sm")}>¿Borrar esta medición? No se puede deshacer.</span>
        <button onClick={() => setConfirmando(false)} className="min-h-[44px] px-4 rounded-xl border border-gray-400 bg-white text-gray-800 text-sm font-medium">No</button>
        <button onClick={() => { acciones.borrar(m.id); setConfirmando(false); }} className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-sm font-semibold">Sí, borrar</button>
      </div>
    )}
    </div>
  );
}

function SeccionMediciones({ mediciones, claveRango, cargado, error, acciones }: { mediciones: Medicion[]; claveRango: string; cargado: boolean; error: string; acciones: AccionesMedicion }) {
  const personas = Array.from(new Set(mediciones.map((m) => m.persona).filter(Boolean)));
  // "" = mediciones antiguas sin persona: también tienen su botón, si no desaparecían al filtrar
  const opciones: string[] = mediciones.some((m) => !m.persona) && personas.length ? [...personas, ""] : personas;
  const [persona, setPersona] = useState<string | null>(null);
  const activa = persona !== null && opciones.includes(persona) ? persona : null;
  const lista = activa !== null ? mediciones.filter((m) => m.persona === activa) : mediciones;

  // Un fallo de carga no debe parecer «no hay nada» (ni imprimirse así para el médico)
  if (error) return <p role="alert" className="text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error} Comprueba la conexión y recarga la página antes de imprimir.</p>;
  if (!cargado) return <p className="text-gray-400 text-center py-8">Cargando mediciones...</p>;

  if (!mediciones.length) {
    return (
      <div className="text-center py-8 space-y-1">
        <p className="text-gray-500">No hay mediciones en este período.</p>
        <p className="text-sm text-gray-600 print:hidden">Se apuntan en Hoy, en la tarjeta «Mediciones».</p>
      </div>
    );
  }
  const meses = agruparPorMes([...lista].sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`)));

  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-500">{plural(lista.length, "medición", "mediciones")}{activa ? ` de ${activa}` : activa === "" ? " sin nombre" : ""}</p>
      {opciones.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 print:hidden" role="group" aria-label="De quién son las mediciones">
          <span className="text-sm text-gray-700">De quién:</span>
          {[null, ...opciones].map((p) => (
            <button key={p ?? "todas"} onClick={() => setPersona(p)} aria-pressed={activa === p}
              className={cn("min-h-[44px] px-3 rounded-xl border text-sm font-medium",
                activa === p ? "bg-gray-700 text-white border-gray-700" : "bg-white text-gray-700 border-gray-300")}>
              {p === null ? "Todas" : p || "Sin nombre"}
            </button>
          ))}
        </div>
      )}
      {meses.map(([mes, items], i) => (
        <MesPlegable key={`${mes}-${claveRango}-${activa ?? "todas"}`} titulo={mesLabel(mes)}
          resumen={plural(items.length, "medición", "mediciones")} abiertoInicial={i === 0}>
          <div className="space-y-1.5">
            {items.map((m) => <FilaMedicionHistorial key={m.id} m={m} acciones={acciones} conPersona={opciones.length > 1 && activa === null} />)}
          </div>
        </MesPlegable>
      ))}
    </div>
  );
}

// ── Calendario mensual ────────────────────────────────────────────────────────
const DIAS_SEMANA = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MESES_NOMBRE = ["Enero","Febrero","Marzo","Abril","Mayo","Junio",
                      "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];

function getMesesEnRango(desde: string, hasta: string): { año: number; mes: number }[] {
  const result: { año: number; mes: number }[] = [];
  const [dA, dM] = desde.split("-").map(Number);
  const [hA, hM] = hasta.split("-").map(Number);
  let a = dA, m = dM;
  while (a < hA || (a === hA && m <= hM)) {
    result.push({ año: a, mes: m - 1 });
    m++; if (m > 12) { m = 1; a++; }
  }
  return result;
}


// En papel cada día tiene un alto fijo: si no cabe todo, se dice cuántas faltan (antes se perdían sin aviso).
// Hasta 3 cosas: 2 líneas cada una; de 4 a 6: una línea; más de 6: 5 y «+N más».
function CeldaImpresa({ children }: { children: React.ReactNode }) {
  const items = Children.toArray(children);
  const n = items.length;
  const visibles = n > 6 ? items.slice(0, 5) : items;
  return (
    <div className={cn("space-y-px", n > 3 ? "[&>*]:truncate" : "[&>*]:line-clamp-2")}>
      {visibles}
      {n > visibles.length && (
        <div className="text-[9px] print:text-[10px] leading-tight font-semibold text-gray-700">+{n - visibles.length} más (ver la lista)</div>
      )}
    </div>
  );
}

function CalendarioMes({ año, mes, renderDia, leyenda, titulo }: {
  titulo?: string;
  año: number; mes: number;
  renderDia: (fecha: string) => React.ReactNode;
  leyenda?: React.ReactNode;
}) {
  const primerDia = new Date(año, mes, 1);
  const diasEnMes = new Date(año, mes + 1, 0).getDate();
  let offset = primerDia.getDay() - 1;
  if (offset < 0) offset = 6;

  const celdas: (string | null)[] = [];
  for (let i = 0; i < offset; i++) celdas.push(null);
  for (let d = 1; d <= diasEnMes; d++)
    celdas.push(`${año}-${String(mes + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
  while (celdas.length % 7 !== 0) celdas.push(null);

  const filas: (string | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) filas.push(celdas.slice(i, i + 7));

  return (
    <div className="cal-mes-completo flex flex-col border border-gray-300 overflow-hidden mb-8 print:mb-0"
         style={{ height: "440px" }}>
      {/* Cabecera del mes */}
      <div className="bg-sky-600 text-white text-center py-2 font-bold text-sm flex-shrink-0 print:py-1">
        {MESES_NOMBRE[mes]} {año}{titulo ? ` · ${titulo}` : ""}
      </div>
      {leyenda && (
        <div className="px-2 py-0.5 bg-gray-50 border-b border-gray-200 flex-shrink-0 text-[9px] flex flex-wrap gap-1">
          {leyenda}
        </div>
      )}
      {/* Cabecera días semana */}
      <div className="grid grid-cols-7 bg-gray-100 border-b border-gray-200 flex-shrink-0">
        {DIAS_SEMANA.map((d, i) => (
          <div key={d} className={cn("text-center py-1 text-[10px] font-semibold text-gray-600",
            i < 6 && "border-r border-gray-200")}>
            {d}
          </div>
        ))}
      </div>
      {/* Filas del calendario — flex para repartir altura uniformemente */}
      <div className="flex-1 flex flex-col min-h-0">
        {filas.map((fila, fi) => (
          <div key={fi} className={cn("flex-1 grid grid-cols-7 min-h-0", fi < filas.length - 1 && "border-b border-gray-100")}>
            {fila.map((fecha, ci) => (
              <div key={ci} className={cn("p-0.5 overflow-hidden flex flex-col min-h-0",
                ci < 6 && "border-r border-gray-100")}>
                {fecha && (
                  <>
                    <span className="text-[10px] print:text-[11px] font-bold text-gray-600 leading-tight flex-shrink-0">
                      {parseInt(fecha.split("-")[2])}
                    </span>
                    <div className="flex-1 overflow-hidden mt-0.5">
                      <CeldaImpresa>{renderDia(fecha)}</CeldaImpresa>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function CalendarioTareas({ tareas, calDesde, calHasta, titulo }: { tareas: Tarea[]; calDesde: string; calHasta: string; titulo?: string }) {
  const porFecha = useMemo(() => {
    const m: Record<string, Tarea[]> = {};
    for (const t of tareas) (m[t.fecha] ??= []).push(t);
    return m;
  }, [tareas]);

  return (
    <div>
      {getMesesEnRango(calDesde, calHasta).map(({ año, mes }) => (
        <CalendarioMes key={`${año}-${mes}`} año={año} mes={mes} titulo={titulo}
          leyenda={<span className="text-gray-700">✓ hecha · «·» pendiente · «–» descartada</span>}
          renderDia={(fecha) => (porFecha[fecha] ?? []).map((t) => (
            <div key={t.id} className={cn("text-[9px] print:text-[10px] leading-tight break-words",
              t.completada ? "text-green-800 font-medium" : t.descartada ? "text-gray-500 line-through" : "text-gray-800")}>
              {t.completada ? "✓" : t.descartada ? "–" : "·"} {t.texto}
            </div>
          ))}
        />
      ))}
    </div>
  );
}

function CalendarioMedicacion({ meds, calDesde, calHasta, titulo }: { meds: Medicacion[]; calDesde: string; calHasta: string; titulo?: string }) {
  const hoy = hoyLocal();
  return (
    <div>
      {getMesesEnRango(calDesde, calHasta).map(({ año, mes }) => (
        <CalendarioMes key={`${año}-${mes}`} año={año} mes={mes} titulo={titulo}
          leyenda={meds.map((m) => (
            <span key={m.id} className="bg-purple-100 text-purple-700 px-1 py-px rounded">{m.nombre}{sufijoDueno(m.para, miNombreEnEsteMovil())}</span>
          ))}
          renderDia={(fecha) => {
            if (fecha > hoy) return null;
            return meds.filter((m) => m.fechaInicio <= fecha && fecha <= m.fechaFin).map((m) => {
              const tomadas = m.horas.filter((h) => m.completadasEn.includes(`${fecha}_${h}`)).length;
              const total = m.horas.length;
              return (
                <div key={m.id} className={cn("text-[9px] print:text-[10px] leading-tight break-words font-medium",
                  tomadas === total ? "text-green-700" : tomadas === 0 ? "text-red-600" : "text-amber-600")}>
                  {tomadas === total ? "✓" : tomadas === 0 ? "✗" : `${tomadas}/${total}`} {m.nombre}
                </div>
              );
            });
          }}
        />
      ))}
    </div>
  );
}

function CalendarioCitas({ citas, calDesde, calHasta, titulo }: { citas: Cita[]; calDesde: string; calHasta: string; titulo?: string }) {
  const hoy = hoyLocal();
  const porFecha = useMemo(() => {
    const m: Record<string, Cita[]> = {};
    for (const c of citas) (m[c.fecha] ??= []).push(c);
    return m;
  }, [citas]);

  return (
    <div>
      {getMesesEnRango(calDesde, calHasta).map(({ año, mes }) => (
        <CalendarioMes key={`${año}-${mes}`} año={año} mes={mes} titulo={titulo}
          renderDia={(fecha) => (porFecha[fecha] ?? []).map((c) => (
            <div key={c.id} className={cn("text-[9px] print:text-[10px] leading-tight break-words",
              c.realizada ? "text-green-700" : fecha <= hoy ? "text-red-600" : "text-sky-700")}>
              {c.realizada ? "✓" : "·"} {c.hora} {c.titulo}
            </div>
          ))}
        />
      ))}
    </div>
  );
}

function CalendarioMediciones({ mediciones, calDesde, calHasta, titulo }: { mediciones: Medicion[]; calDesde: string; calHasta: string; titulo?: string }) {
  const porFecha = useMemo(() => {
    const m: Record<string, Medicion[]> = {};
    for (const x of [...mediciones].sort((a, b) => a.hora.localeCompare(b.hora))) (m[x.fecha] ??= []).push(x);
    return m;
  }, [mediciones]);
  const variasPersonas = new Set(mediciones.map((m) => m.persona).filter(Boolean)).size > 1;
  return (
    <div>
      {getMesesEnRango(calDesde, calHasta).map(({ año, mes }) => (
        <CalendarioMes key={`${año}-${mes}`} año={año} mes={mes} titulo={titulo}
          renderDia={(fecha) => (porFecha[fecha] ?? []).map((m) => (
            <div key={m.id} className="text-[9px] print:text-[10px] leading-tight break-words text-gray-800">
              {m.hora} {TIPOS_MEDICION[m.tipo].corta} {formatearValor(m)}{variasPersonas && m.persona ? ` (${m.persona})` : ""}
            </div>
          ))}
        />
      ))}
    </div>
  );
}

// ── Calendario en pantalla (28-dic-2026) ──────────────────────────────────────
// El de arriba es para imprimir en A4 (texto dentro de cada día). En el móvil esas
// celdas medían ~50 px con letra de 9 px: ilegible. Aquí, un mes cada vez, cada día
// con una pastilla «hechas/total» y un color común a todas las pestañas, y al tocar
// un día, un panel con todo lo de ese día en letra grande.
type ColorDia = "verde" | "ambar" | "rojo" | "rosa" | "azul" | "gris" | "oscuro";
interface EstadoDia { texto: string; color: ColorDia; detalle: string }

const CLASE_COLOR: Record<ColorDia, string> = {
  verde: "bg-green-700 text-white",
  ambar: "bg-amber-300 text-gray-900",
  rojo:  "bg-red-600 text-white",
  // Medicación sin tomas: casi siempre es «no se apuntó», no «no se dio»; por eso no grita
  rosa:  "bg-rose-100 text-rose-900 !border-rose-300",
  azul:  "bg-sky-700 text-white",
  gris:  "bg-gray-200 text-gray-700",
  oscuro: "bg-gray-700 text-white",
};

const DIAS_LARGO = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function fechaLarga(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const dia = DIAS_LARGO[new Date(a, m - 1, d).getDay()];
  return `${dia}, ${d} de ${MESES_NOMBRE[m - 1].toLowerCase()} de ${a}`;
}

function sumarDias(fecha: string, n: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const x = new Date(a, m - 1, d + n);
  return `${x.getFullYear()}-${pad2(x.getMonth() + 1)}-${pad2(x.getDate())}`;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Regla común: verde = todo hecho; azul = hoy o más adelante, aún por hacer;
// ámbar = día pasado con una parte; rojo = día pasado sin nada.
function colorSegun(hechas: number, total: number, fecha: string, hoy: string): ColorDia {
  if (hechas >= total) return "verde";
  if (fecha >= hoy) return "azul";
  return hechas > 0 ? "ambar" : "rojo";
}

function estadoTareas(lista: Tarea[] | undefined, fecha: string, hoy: string): EstadoDia | null {
  if (!lista?.length) return null;
  // Las descartadas (sin hacer) ya no hacen falta: no cuentan en el total
  const activas = lista.filter((t) => t.completada || !t.descartada);
  if (!activas.length) return { texto: "–", color: "gris", detalle: plural(lista.length, "tarea descartada", "tareas descartadas") };
  const hechas = activas.filter((t) => t.completada).length;
  return {
    texto: `${hechas}/${activas.length}`,
    color: colorSegun(hechas, activas.length, fecha, hoy),
    detalle: `${plural(activas.length, "tarea", "tareas")}, ${plural(hechas, "hecha", "hechas")}`,
  };
}

function medsDelDia(meds: Medicacion[], fecha: string): Medicacion[] {
  return meds.filter((m) => m.fechaInicio <= fecha && fecha <= m.fechaFin && m.horas.length > 0);
}

function estadoMedicacion(meds: Medicacion[], fecha: string, hoy: string): EstadoDia | null {
  if (fecha > hoy) return null; // las tomas de mañana aún no se pueden haber dado
  const activas = medsDelDia(meds, fecha);
  const esperadas = activas.reduce((s, m) => s + m.horas.length, 0);
  if (!esperadas) return null;
  const tomadas = activas.reduce((s, m) => s + m.horas.filter((h) => m.completadasEn.includes(`${fecha}_${h}`)).length, 0);
  const color = colorSegun(tomadas, esperadas, fecha, hoy);
  return {
    texto: `${tomadas}/${esperadas}`,
    color: color === "rojo" ? "rosa" : color,
    detalle: `${plural(esperadas, "toma", "tomas")}, ${plural(tomadas, "marcada", "marcadas")}`,
  };
}

function estadoCitas(lista: Cita[] | undefined, fecha: string, hoy: string): EstadoDia | null {
  if (!lista?.length) return null;
  const hechas = lista.filter((c) => c.realizada).length;
  const futura = fecha > hoy;
  return {
    // En días que aún no han llegado basta con cuántas hay
    texto: futura && hechas < lista.length ? String(lista.length) : `${hechas}/${lista.length}`,
    color: colorSegun(hechas, lista.length, fecha, hoy),
    detalle: futura ? plural(lista.length, "cita", "citas") : `${plural(lista.length, "cita", "citas")}, ${plural(hechas, "realizada", "realizadas")}`,
  };
}

// Mediciones: no hay «hecho» o «sin hacer»; solo cuántas se tomaron ese día
function estadoMediciones(lista: Medicion[] | undefined): EstadoDia | null {
  if (!lista?.length) return null;
  return { texto: String(lista.length), color: "oscuro", detalle: plural(lista.length, "medición", "mediciones") };
}

const LEYENDA: Record<TabCal, [ColorDia, string, string][]> = {
  tareas:     [["verde", "2/2", "Todas hechas"], ["ambar", "1/2", "Una parte"], ["rojo", "0/2", "Ninguna hecha"], ["azul", "1/2", "Hoy o próximo"], ["gris", "–", "Descartadas"]],
  medicacion: [["verde", "3/3", "Todas apuntadas"], ["ambar", "1/3", "Una parte"], ["rosa", "0/3", "Sin apuntar"], ["azul", "1/3", "Hoy"]],
  mediciones: [["oscuro", "2", "Mediciones apuntadas ese día"]],
  citas:      [["verde", "1/1", "Realizada"], ["ambar", "1/2", "Alguna"], ["rojo", "0/1", "Sin confirmar"], ["azul", "1", "Próxima u hoy"]],
};

function CalendarioPantalla({ tab, mes, hoy, estado, seleccionado, onSeleccionar, onMes, onEsteMes, puedeAvanzar }: {
  tab: TabCal;
  mes: string; hoy: string;
  estado: (fecha: string) => EstadoDia | null;
  seleccionado: string | null;
  onSeleccionar: (fecha: string) => void;
  onMes: (sentido: 1 | -1) => void;
  onEsteMes: () => void;
  puedeAvanzar: boolean;
}) {
  const [a, m] = mes.split("-").map(Number);
  const diasEnMes = new Date(a, m, 0).getDate();
  let offset = new Date(a, m - 1, 1).getDay() - 1;
  if (offset < 0) offset = 6;
  const celdas: (string | null)[] = Array(offset).fill(null);
  for (let d = 1; d <= diasEnMes; d++) celdas.push(`${mes}-${pad2(d)}`);
  while (celdas.length % 7 !== 0) celdas.push(null);
  const nombreMes = `${MESES_NOMBRE[m - 1]} ${a}`;

  return (
    <div className="bg-white rounded-2xl border border-beige-200 overflow-hidden">
      {/* Mes con flechas */}
      <div className="flex items-center gap-2 px-2 py-2 border-b border-beige-200">
        <button onClick={() => onMes(-1)} aria-label="Mes anterior"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-beige-200 text-gray-700 hover:bg-beige-50">
          <ChevronLeft size={22} />
        </button>
        <div className="flex-1 text-center">
          <h2 className="text-lg font-bold text-gray-800">{nombreMes}</h2>
          {mes !== hoy.slice(0, 7) && (
            <button onClick={onEsteMes} className="min-h-[32px] text-sm font-medium text-sky-700 underline">Volver a este mes</button>
          )}
        </div>
        <button onClick={() => onMes(1)} disabled={!puedeAvanzar} aria-label="Mes siguiente"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-beige-200 text-gray-700 hover:bg-beige-50 disabled:opacity-30 disabled:cursor-not-allowed">
          <ChevronRight size={22} />
        </button>
      </div>
      {/* Leyenda en palabras, compacta para que los días se vean sin bajar */}
      <div className="px-3 py-2 border-b border-beige-200 space-y-1.5">
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {LEYENDA[tab].map(([color, ejemplo, texto]) => (
            <li key={color} className="flex items-center gap-1.5 text-sm text-gray-700">
              <span className={cn("text-[13px] font-bold leading-none px-1.5 py-1 rounded-md flex-shrink-0 border border-transparent", CLASE_COLOR[color])}>{ejemplo}</span>
              {texto}
            </li>
          ))}
        </ul>
        {tab === "medicacion" && <p className="text-sm text-gray-700">«Sin apuntar» no es «no se dio»: quizá se dio y no se anotó.</p>}
        <p className="text-sm text-gray-600">Toca un día para ver qué hubo. Sin color: nada apuntado. Borde azul: hoy. Marco negro: el día abierto.</p>
      </div>
      {/* Días de la semana */}
      <div className="grid grid-cols-7 bg-gray-50 border-b border-beige-200" aria-hidden="true">
        {DIAS_SEMANA.map((d) => (
          <div key={d} className="text-center py-1.5 text-sm font-semibold text-gray-600">{d}</div>
        ))}
      </div>
      {/* Días */}
      <div className="grid grid-cols-7 gap-px bg-beige-200">
        {celdas.map((fecha, i) => {
          if (!fecha) return <div key={i} className="bg-gray-50 min-h-[60px]" />;
          const e = estado(fecha);
          const esHoy = fecha === hoy;
          const elegido = fecha === seleccionado;
          const dia = parseInt(fecha.slice(8));
          return (
            <button
              key={fecha}
              onClick={() => onSeleccionar(fecha)}
              aria-pressed={elegido}
              aria-label={`${fechaLarga(fecha)}${esHoy ? " (hoy)" : ""}: ${e ? e.detalle : "nada apuntado"}`}
              className={cn(
                "relative min-h-[60px] flex flex-col items-center justify-start gap-1 pt-1 pb-1.5",
                elegido ? "bg-sky-50" : "bg-white hover:bg-beige-50",
              )}
            >
              {/* Hoy con borde; el día elegido con un borde más grueso */}
              {(esHoy || elegido) && (
                <span aria-hidden="true" className={cn("absolute inset-0 pointer-events-none",
                  elegido ? "border-[3px] border-gray-800" : "border-2 border-sky-600")} />
              )}
              <span className={cn("text-sm leading-none", esHoy ? "font-bold text-sky-700" : "text-gray-600")}>{dia}</span>
              {e && (
                <span className={cn("text-[13px] font-bold leading-none px-1.5 py-1 rounded-md border border-transparent", CLASE_COLOR[e.color])}>
                  {e.texto}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Tomas de un medicamento en un día, en grande, con confirmación (como en la Lista)
function TomasDelDia({ med, fecha, onToggleToma }: { med: Medicacion; fecha: string; onToggleToma: ToggleToma }) {
  const [pendiente, setPendiente] = useState<string | null>(null);
  const tomaSet = new Set(med.completadasEn);
  return (
    <div className="space-y-2">
      <p className="text-[17px] font-semibold text-gray-800">{med.nombre}{sufijoDueno(med.para, miNombreEnEsteMovil())}{med.dosis ? ` — ${med.dosis}` : ""}</p>
      <div className="flex gap-2 flex-wrap">
        {med.horas.map((hora) => {
          const clave = `${fecha}_${hora}`;
          const tomada = tomaSet.has(clave);
          const detalle = tomada ? textoToma(med.tomasInfo?.[clave], fecha) : "";
          return (
            <button
              key={hora}
              onClick={() => setPendiente(pendiente === clave ? null : clave)}
              aria-label={`${tomada ? "Desmarcar" : "Marcar como tomada"} la toma de las ${hora}`}
              className={cn(
                "min-h-[48px] px-3 rounded-xl text-base font-medium flex items-center gap-1.5 border",
                tomada ? "bg-sage-50 border-sage-300 text-sage-800" : "bg-red-50 border-red-200 text-red-700",
                pendiente === clave && "ring-2 ring-gray-800",
              )}
            >
              {tomada ? <Check size={18} /> : <X size={18} />}
              {hora} · {tomada ? "Tomada" : "Sin apuntar"}
              {tomada && detalle && <span className="text-sm font-normal">(apuntada: {detalle})</span>}
            </button>
          );
        })}
      </div>
      {pendiente && (
        <ConfirmacionInline
          texto={(tomaSet.has(pendiente)
            ? `¿Quitar la toma de las ${pendiente.split("_")[1]}? (si al final no se la diste)`
            : `¿Le diste la toma de las ${pendiente.split("_")[1]}?`)
            + (esAntigua(fecha) ? ` ${AVISO_ANTIGUA}` : "")}
          onNo={() => setPendiente(null)}
          onSi={() => { onToggleToma(med.id, pendiente, !tomaSet.has(pendiente)); setPendiente(null); }}
        />
      )}
    </div>
  );
}

function PanelDia({ fecha, hoy, tab, tareasDia, citasDia, medicionesDia, meds, accionesTarea, accionesCita, accionesMedicion, onToggleToma, onDia, onCerrar, puedeSiguiente }: {
  fecha: string; hoy: string; tab: TabCal;
  tareasDia: Tarea[]; citasDia: Cita[]; medicionesDia: Medicion[]; meds: Medicacion[];
  accionesTarea: AccionesTarea; accionesCita: AccionesCita; accionesMedicion: AccionesMedicion; onToggleToma: ToggleToma;
  onDia: (sentido: 1 | -1) => void; onCerrar: () => void; puedeSiguiente: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Al abrir o cambiar de día, que el panel quede a la vista (la barra de abajo tapa ~10 rem)
  useEffect(() => { ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [fecha]);
  const futura = fecha > hoy;
  const medsDia = medsDelDia(meds, fecha);

  return (
    <div ref={ref} className="scroll-mb-40 bg-white rounded-2xl border-2 border-gray-800 p-4 space-y-4" data-panel-dia>
      <div className="flex items-center gap-2">
        <button onClick={() => onDia(-1)} aria-label="Día anterior"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-beige-200 text-gray-700 hover:bg-beige-50 flex-shrink-0">
          <ChevronLeft size={22} />
        </button>
        <div className="flex-1 text-center">
          <h3 className="text-lg font-bold text-gray-800 leading-tight" aria-live="polite">{fechaLarga(fecha)}</h3>
          {fecha === hoy && <p className="text-sm font-semibold text-sky-700">Hoy</p>}
        </div>
        <button onClick={() => onDia(1)} disabled={!puedeSiguiente} aria-label="Día siguiente"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-beige-200 text-gray-700 hover:bg-beige-50 disabled:opacity-30 disabled:cursor-not-allowed flex-shrink-0">
          <ChevronRight size={22} />
        </button>
      </div>

      {tab === "tareas" && (
        futura ? (
          <p className="text-[17px] text-gray-600">Las tareas de días que aún no han llegado están en Hoy, en «Próximos días».</p>
        ) : tareasDia.length ? (
          <div className="space-y-2">
            <p className="text-base text-gray-700">Para marcar una como hecha, cambiarla o borrarla, toca «Corregir».</p>
            {tareasDia.map((t) => <FilaTareaHistorial key={t.id} t={t} acciones={accionesTarea} grande />)}
          </div>
        ) : (
          <p className="text-[17px] text-gray-600">No hay tareas apuntadas este día.</p>
        )
      )}

      {tab === "medicacion" && (
        futura ? (
          <p className="text-[17px] text-gray-600">Este día aún no ha llegado: sus tomas se marcan en Hoy.</p>
        ) : medsDia.length ? (
          <div className="space-y-4">
            <p className="text-base text-gray-700">«Sin apuntar» no quiere decir que no se diera. Si se la diste y no lo anotaste, tócala y te preguntará.</p>
            {medsDia.map((m) => <TomasDelDia key={m.id} med={m} fecha={fecha} onToggleToma={onToggleToma} />)}
          </div>
        ) : (
          <p className="text-[17px] text-gray-600">No había medicación este día.</p>
        )
      )}

      {tab === "citas" && (
        citasDia.length ? (
          <div className="space-y-3">
            <p className="text-base text-gray-700">Para apuntar que fuiste, cambiarla o borrarla, toca «Corregir».</p>
            {citasDia.map((c) => <FilaCitaHistorial key={c.id} c={c} hoy={hoy} acciones={accionesCita} grande />)}
          </div>
        ) : (
          <p className="text-[17px] text-gray-600">No hay citas este día.</p>
        )
      )}

      {tab === "mediciones" && (
        medicionesDia.length ? (
          <div className="space-y-3">
            {medicionesDia.map((m) => (
              <FilaMedicionHistorial key={m.id} m={m} grande acciones={accionesMedicion}
                conPersona={new Set(medicionesDia.map((x) => x.persona).filter(Boolean)).size > 1} />
            ))}
          </div>
        ) : (
          <p className="text-[17px] text-gray-600">No hay mediciones apuntadas este día.</p>
        )
      )}

      <button onClick={onCerrar}
        className="w-full min-h-[48px] rounded-xl border border-beige-200 bg-beige-50 text-gray-700 font-medium">
        Volver al mes
      </button>
    </div>
  );
}

// Desplegable de período (1 mes, 3 meses...): letra de 16 px para que el iPhone no amplíe al tocarlo
function SelectorPeriodo({ etiqueta, valor, onCambiar }: { etiqueta: string; valor: number; onCambiar: (i: number) => void }) {
  return (
    <label className="inline-flex items-center gap-2 text-sm text-gray-700">
      {etiqueta}:
      <select
        value={valor}
        onChange={(e) => onCambiar(Number(e.target.value))}
        className="min-h-[44px] rounded-xl border border-beige-200 bg-white px-2 text-base text-gray-800"
      >
        {PERIODOS.map((p, i) => <option key={i} value={i}>{p.label}</option>)}
      </select>
    </label>
  );
}

// ── Página principal ──────────────────────────────────────────────────────────
export default function HistorialPage() {
  const [tab, setTab] = useState<Tab>("tareas");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search).get("tab");
    if (p === "medicacion" || p === "tareas" || p === "citas" || p === "mediciones" || p === "diario") setTab(p);
  }, []);
  const [periodoIdx, setPeriodo]         = useState(1);
  const [tareas, setTareas]             = useState<Tarea[]>([]);
  const [citas, setCitas]               = useState<Cita[]>([]);
  const [meds, setMeds]                 = useState<Medicacion[]>([]);
  const [cargando, setCargando]         = useState(true);
  // Tras la primera carga, al cambiar de mes se deja lo de antes a la vista (sin «Cargando...»), para que no salte la página
  const [yaCargado, setYaCargado]       = useState(false);
  const [sesion]                        = useState(getSesion);
  // Mediciones: el mismo hook que Hoy, /mediciones y el informe (junta lo del grupo y lo de este móvil)
  const { mediciones: todasMediciones, cargado: medicionesCargadas, error: errorMediciones, editar: editarMedicion, eliminar: eliminarMedicion, sesion: sesionMed } = useMediciones();
  const [medEditando, setMedEditando] = useState<Medicion | null>(null);
  const quienMediciones = usePersonasMediciones(todasMediciones);
  const accionesMedicion: AccionesMedicion = { corregir: setMedEditando, borrar: (id) => { void eliminarMedicion(id); }, claveDe: (m) => claveDe(m, quienMediciones) };
  const [vistaCalendario, setVistaCalendario] = useState(false);
  const [errorAccion, setErrorAccion] = useState("");
  // Calendario en pantalla: un mes cada vez (empieza en el actual) y el día abierto
  const [mesCal, setMesCal] = useState(mesActual);
  const [diaSel, setDiaSel] = useState<string | null>(null);

  // Recordar si la persona prefiere Lista o Calendario (se lee tras montar: evita aviso de hidratación)
  useEffect(() => {
    if (localStorage.getItem("cf_historial_vista") === "calendario") setVistaCalendario(true);
  }, []);
  const elegirVista = (calendario: boolean) => {
    setVistaCalendario(calendario);
    try { localStorage.setItem("cf_historial_vista", calendario ? "calendario" : "lista"); } catch { /* sin espacio o bloqueado: solo no se recuerda */ }
  };

  // Ventana de meses naturales que termina en mesFin (por defecto, el mes actual).
  // La comparten la vista Lista y la vista Calendario.
  const [mesFin, setMesFin] = useState(mesActual);
  const numMeses = PERIODOS[periodoIdx].meses;
  const mesIni = sumarMeses(mesFin, -(numMeses - 1));
  const desde = `${mesIni}-01`;
  const hasta = ultimoDiaMes(mesFin);
  const esMesActual = mesFin === mesActual();
  // Hacia delante solo hasta 12 meses (citas futuras); hacia atrás sin límite
  const puedeAvanzar = mesFin < sumarMeses(mesActual(), 12);

  // Cambiar cuántos meses: la ventana sigue acabando en el mes que se ve (no salta al actual,
  // ni mueve el calendario ni cierra el día abierto). Igual en Lista, Diario y la caja de imprimir.
  const seleccionarPeriodo = (i: number) => setPeriodo(i);
  const moverVentana = (sentido: 1 | -1) => {
    const nuevoFin = sumarMeses(mesFin, sentido * numMeses);
    setMesFin(nuevoFin);
    setMesCal(nuevoFin);
    setDiaSel(null);
  };
  const volverAEsteMes = () => {
    setMesFin(mesActual());
    setMesCal(mesActual());
    setDiaSel(null);
  };
  // Atajo «Imprimir o médico ↓»: baja a la caja final y lleva allí el foco (teclado y lector de pantalla)
  const irACajaImprimir = () => {
    const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("imprimir")?.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" });
    document.getElementById("imprimir-titulo")?.focus({ preventScroll: true });
  };
  // Calendario de un mes en pantalla (el Diario no tiene calendario: usa la lista con navegador)
  const calPantalla = vistaCalendario && tab !== "diario";

  // Cambiar el mes del calendario de pantalla. Lo que se imprime acaba SIEMPRE en el mes que
  // se ve (en las dos direcciones), como dice la caja de imprimir. false = no se puede.
  const irAMesCal = (nuevo: string): boolean => {
    if (nuevo > ultimoMesPosible) return false;
    setMesFin(nuevo);
    setMesCal(nuevo);
    return true;
  };
  const moverMesCal = (sentido: 1 | -1) => {
    if (irAMesCal(sumarMeses(mesCal, sentido))) setDiaSel(null);
  };
  const moverDia = (sentido: 1 | -1) => {
    if (!diaSel) return;
    const nuevo = sumarDias(diaSel, sentido);
    if (nuevo.slice(0, 7) !== mesCal && !irAMesCal(nuevo.slice(0, 7))) return;
    setDiaSel(nuevo);
  };
  // Último mes al que se puede llegar (citas de hasta 12 meses en adelante)
  const ultimoMesPosible = sumarMeses(mesActual(), 12);

  // Las tareas apuntadas para otro día aún no son historial: solo hasta hoy (salen en Hoy, «Próximos días»)
  const hastaTareas = hasta < hoyLocal() ? hasta : hoyLocal();

  useEffect(() => {
    // Si se cambia de período deprisa, una respuesta antigua no debe pisar a la nueva
    let vigente = true;
    setCargando(true);

    if (!sesion) {
      const t: Tarea[]      = JSON.parse(localStorage.getItem("cf_tareas")        ?? "[]");
      const c: Cita[]       = JSON.parse(localStorage.getItem("cf_citas")         ?? "[]");
      const m: Medicacion[] = JSON.parse(localStorage.getItem("cf_medicaciones")  ?? "[]");
      setTareas(t.filter(x => x.fecha >= desde && x.fecha <= hastaTareas));
      setCitas(c.filter(x => x.fecha >= desde && x.fecha <= hasta));
      setMeds(m);
      setCargando(false);
      setYaCargado(true);
    } else {
      (async () => {
        const gid = sesion.grupoId;
        const [{ data: t }, { data: c }, { data: m }] = await Promise.all([
          supabase.from("tareas").select("*").eq("grupo_id", gid)
            .gte("fecha", desde).lte("fecha", hastaTareas),
          supabase.from("citas").select("*").eq("grupo_id", gid)
            .gte("fecha", desde).lte("fecha", hasta),
          supabase.from("medicaciones").select("*").eq("grupo_id", gid),
        ]);
        if (!vigente) return;
        setTareas((t ?? []).map(fromDbTarea));
        setCitas((c ?? []).map(fromDbCita));
        setMeds((m ?? []).map(fromDbMed));
        setCargando(false);
        setYaCargado(true);
      })();
    }
    return () => { vigente = false; };
  }, [sesion?.grupoId, desde, hasta, hastaTareas]);

  // ── Corrección desde el historial ──
  // Al marcar o desmarcar, la tarea deja de estar "descartada" (vuelve a contar como hecha o pendiente)
  const marcarTarea: MarcarTarea = async (t, completada) => {
    const cambios = { completada, descartada: false, completadaPor: completada ? (sesion?.miNombre ?? "") : "" };
    setTareas((prev) => prev.map((x) => x.id === t.id ? { ...x, ...cambios } : x));
    if (!sesion) {
      const todas: Tarea[] = JSON.parse(localStorage.getItem("cf_tareas") ?? "[]");
      localStorage.setItem("cf_tareas", JSON.stringify(todas.map((x) => x.id === t.id ? { ...x, ...cambios } : x)));
      return;
    }
    await supabase.from("tareas")
      .update({ completada, descartada: false, completada_por: cambios.completadaPor })
      .eq("id", t.id).eq("grupo_id", sesion.grupoId);
  };

  const descartarTarea = async (t: Tarea, descartada: boolean) => {
    setTareas((prev) => prev.map((x) => x.id === t.id ? { ...x, descartada } : x));
    if (!sesion) { cambiarLocal<Tarea>("cf_tareas", (l) => l.map((x) => x.id === t.id ? { ...x, descartada } : x)); return; }
    const { error } = await supabase.from("tareas").update({ descartada }).eq("id", t.id).eq("grupo_id", sesion.grupoId); if (error) setErrorAccion(MSG_ERROR);
  };
  const editarTextoTarea = async (t: Tarea, texto: string) => {
    setTareas((prev) => prev.map((x) => x.id === t.id ? { ...x, texto } : x));
    if (!sesion) { cambiarLocal<Tarea>("cf_tareas", (l) => l.map((x) => x.id === t.id ? { ...x, texto } : x)); return; }
    const { error } = await supabase.from("tareas").update({ texto }).eq("id", t.id).eq("grupo_id", sesion.grupoId); if (error) setErrorAccion(MSG_ERROR);
  };
  const borrarTarea = async (t: Tarea) => {
    setTareas((prev) => prev.filter((x) => x.id !== t.id));
    if (!sesion) { cambiarLocal<Tarea>("cf_tareas", (l) => l.filter((x) => x.id !== t.id)); return; }
    const { error } = await supabase.from("tareas").delete().eq("id", t.id).eq("grupo_id", sesion.grupoId); if (error) setErrorAccion(MSG_ERROR);
  };
  const descartarVarias = async (ids: string[]) => {
    const set = new Set(ids);
    setTareas((prev) => prev.map((x) => set.has(x.id) ? { ...x, descartada: true } : x));
    if (!sesion) { cambiarLocal<Tarea>("cf_tareas", (l) => l.map((x) => set.has(x.id) && !x.completada ? { ...x, descartada: true } : x)); return; }
    // En lotes (una lista larga de ids no cabe en la URL) y solo las que siguen sin hacerse
    for (let i = 0; i < ids.length; i += 50) {
      const { error } = await supabase.from("tareas").update({ descartada: true })
        .in("id", ids.slice(i, i + 50)).eq("grupo_id", sesion.grupoId).eq("completada", false);
      if (error) { setErrorAccion(MSG_ERROR); return; }
    }
  };

  const marcarCita = async (c: Cita, realizada: boolean) => {
    setCitas((prev) => prev.map((x) => x.id === c.id ? { ...x, realizada } : x));
    if (!sesion) { cambiarLocal<Cita>("cf_citas", (l) => l.map((x) => x.id === c.id ? { ...x, realizada } : x)); return; }
    const { error } = await supabase.from("citas").update({ realizada }).eq("id", c.id).eq("grupo_id", sesion.grupoId); if (error) setErrorAccion(MSG_ERROR);
  };
  const editarCita = async (c: Cita, datos: Pick<Cita, "titulo" | "fecha" | "hora" | "lugar" | "notas">) => {
    setCitas((prev) => prev.map((x) => x.id === c.id ? { ...x, ...datos } : x));
    if (!sesion) { cambiarLocal<Cita>("cf_citas", (l) => l.map((x) => x.id === c.id ? { ...x, ...datos } : x)); return; }
    const { error } = await supabase.from("citas").update(datos).eq("id", c.id).eq("grupo_id", sesion.grupoId); if (error) setErrorAccion(MSG_ERROR);
  };
  const borrarCita = async (c: Cita) => {
    setCitas((prev) => prev.filter((x) => x.id !== c.id));
    if (!sesion) { cambiarLocal<Cita>("cf_citas", (l) => l.filter((x) => x.id !== c.id)); return; }
    const { error } = await supabase.from("citas").delete().eq("id", c.id).eq("grupo_id", sesion.grupoId); if (error) setErrorAccion(MSG_ERROR);
  };

  const toggleToma: ToggleToma = async (medId, clave, tomar) => {
    const aplicar = (lista: string[]) =>
      tomar ? (lista.includes(clave) ? lista : [...lista, clave]) : lista.filter((k) => k !== clave);
    const por = sesion?.miNombre ?? "";
    setMeds((prev) => prev.map((m) => m.id === medId
      ? { ...m, completadasEn: aplicar(m.completadasEn), tomasInfo: aplicarInfo(m.tomasInfo, clave, tomar, por) } : m));
    if (!sesion) {
      const todas: Medicacion[] = JSON.parse(localStorage.getItem("cf_medicaciones") ?? "[]");
      localStorage.setItem("cf_medicaciones", JSON.stringify(
        todas.map((m) => m.id === medId
          ? { ...m, completadasEn: aplicar(m.completadasEn), tomasInfo: aplicarInfo(m.tomasInfo, clave, tomar, "") } : m)
      ));
      return;
    }
    // Releer antes de escribir: el array entero se sobrescribe y otro familiar puede haber marcado tomas
    const { data } = await supabase.from("medicaciones").select("completadas_en")
      .eq("id", medId).eq("grupo_id", sesion.grupoId).single();
    const nuevas = aplicar(data?.completadas_en ?? []);
    await supabase.from("medicaciones").update({ completadas_en: nuevas })
      .eq("id", medId).eq("grupo_id", sesion.grupoId);
    setMeds((prev) => prev.map((m) => m.id === medId ? { ...m, completadasEn: nuevas } : m));
    await guardarInfoToma(medId, sesion.grupoId, clave, tomar, sesion.miNombre);
  };

  // ── Datos por día para el calendario de pantalla ──
  const hoy = hoyLocal();
  const tareasPorFecha = useMemo(() => {
    const m: Record<string, Tarea[]> = {};
    for (const t of tareas) (m[t.fecha] ??= []).push(t);
    return m;
  }, [tareas]);
  const citasPorFecha = useMemo(() => {
    const m: Record<string, Cita[]> = {};
    for (const c of [...citas].sort((a, b) => a.hora.localeCompare(b.hora))) (m[c.fecha] ??= []).push(c);
    return m;
  }, [citas]);
  const medicionesPeriodo = useMemo(
    () => todasMediciones.filter((m) => m.fecha >= desde && m.fecha <= hasta),
    [todasMediciones, desde, hasta]);
  const medicionesPorFecha = useMemo(() => {
    const m: Record<string, Medicion[]> = {};
    for (const x of [...todasMediciones].sort((a, b) => a.hora.localeCompare(b.hora))) (m[x.fecha] ??= []).push(x);
    return m;
  }, [todasMediciones]);
  const estadoDelDia = (fecha: string): EstadoDia | null =>
    tab === "tareas" ? estadoTareas(tareasPorFecha[fecha], fecha, hoy)
    : tab === "medicacion" ? estadoMedicacion(meds, fecha, hoy)
    : tab === "mediciones" ? estadoMediciones(medicionesPorFecha[fecha])
    : estadoCitas(citasPorFecha[fecha], fecha, hoy);
  const accionesTarea: AccionesTarea = { onMarcar: marcarTarea, onDescartar: descartarTarea, onEditarTexto: editarTextoTarea, onBorrar: borrarTarea };
  const accionesCita: AccionesCita = { onRealizada: marcarCita, onEditar: editarCita, onBorrar: borrarCita };

  // El perfil se lee tras montar: leerlo al pintar daba un título distinto en el servidor (aviso de hidratación)
  const [perfil, setPerfil] = useState<{ nombre?: string } | null>(null);
  useEffect(() => {
    try { setPerfil(JSON.parse(localStorage.getItem("cf_perfil") ?? "null")); } catch { setPerfil(null); }
  }, []);

  const nombreTab = tab === "tareas" ? "Tareas" : tab === "medicacion" ? "Medicación" : tab === "citas" ? "Citas" : tab === "mediciones" ? "Mediciones" : "Diario";
  const tituloCal = `${nombreTab}${perfil?.nombre ? ` de ${perfil.nombre}` : ""} · impreso el ${diaCorto(hoy)}/${hoy.slice(0, 4)}`;
  const tituloPrint = perfil?.nombre
    ? `Historial de cuidados — ${perfil.nombre}`
    : "Historial de cuidados — Cuidador Familiar";

  const tabs: { id: Tab; label: string; Icon: React.ElementType; color: string; colorInactivo: string }[] = [
    { id: "tareas",     label: "Tareas",     Icon: ClipboardList, color: "bg-sage-600 text-white shadow-sm",   colorInactivo: "bg-gray-100 text-gray-700 hover:bg-gray-200"      },
    { id: "medicacion", label: "Medicación", Icon: Pill,          color: "bg-purple-600 text-white shadow-sm", colorInactivo: "bg-gray-100 text-gray-700 hover:bg-gray-200" },
    { id: "citas",      label: "Citas",      Icon: CalendarDays,  color: "bg-sky-600 text-white shadow-sm",    colorInactivo: "bg-gray-100 text-gray-700 hover:bg-gray-200"          },
    { id: "mediciones", label: "Mediciones", Icon: Activity,      color: "bg-teal-700 text-white shadow-sm",   colorInactivo: "bg-gray-100 text-gray-700 hover:bg-gray-200"          },
    { id: "diario",     label: "Diario",     Icon: BookOpen,      color: "bg-violet-600 text-white shadow-sm", colorInactivo: "bg-gray-100 text-gray-700 hover:bg-gray-200" },
  ];

  return (
    <>
      {/* CSS impresión: siempre A4 horizontal para máxima legibilidad */}
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: ${calPantalla ? "6mm" : "12mm"}; }
          main { padding: 0 !important; }
          ${calPantalla ? `
          .cal-mes-completo {
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            height: 194mm !important;
            max-height: 194mm !important;
            overflow: hidden !important;
            margin: 0 !important;
            border-radius: 0 !important;
          }
          .cal-mes-completo:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          ` : `
          .print-section { page-break-inside: avoid; break-inside: avoid; }
          .print-month { page-break-inside: avoid; break-inside: avoid; }
          `}
        }
      `}</style>

      {/* Título solo para impresión — oculto en calendario (cada mes ya lleva cabecera); el Diario sí lo lleva */}
      {!calPantalla && (
        <div className="hidden print:block mb-4">
          <h1 className="text-xl font-bold text-gray-800">{tituloPrint}</h1>
          <p className="text-sm text-gray-500 mt-1">
            {tab === "tareas" ? "Tareas" : tab === "medicacion" ? "Medicación" : tab === "citas" ? "Citas" : tab === "mediciones" ? "Mediciones" : "Diario de incidencias"}
            {" · "}Período: {etiquetaVentana(mesIni, mesFin)}
          </p>
          <hr className="mt-2 border-gray-200" />
        </div>
      )}

      <div className="space-y-5 print:space-y-4">
        {/* Controles — ocultos al imprimir. Arriba solo lo justo para llegar al contenido;
            imprimir y el informe van en una caja al final (#imprimir) */}
        <div className="no-print space-y-3">
          {/* Pestañas */}
          {/* 5 pestañas: en el móvil no caben en una fila (3 arriba y 2 abajo); desde 600 px, en una */}
          <div className="grid grid-cols-6 min-[600px]:grid-cols-5 gap-1.5">
            {tabs.map(({ id, label, Icon, color, colorInactivo }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className={cn(
                  "min-w-0 flex items-center justify-center gap-1 py-3 px-0.5 min-[400px]:px-1 rounded-2xl text-sm max-[359px]:text-[13px] font-semibold transition-all border",
                  "col-span-2 min-[600px]:col-span-1",
                  tab === id ? cn(color, "border-gray-900") : cn(colorInactivo, "border-transparent")
                )}
              >
                {/* En móviles estrechos, solo el texto: con el icono «Medicación» no cabía */}
                <Icon size={15} className="max-[449px]:hidden flex-shrink-0" />
                {label}
              </button>
            ))}
          </div>

          {/* Vista lista / calendario: interruptor de dos mitades («cómo verlo»), y aparte el atajo a imprimir */}
          <div className="flex gap-2 items-center">
            <div className="flex-1 min-w-0 flex rounded-xl border border-gray-300 overflow-hidden" role="group" aria-label="Cómo ver el historial">
              <button
                onClick={() => elegirVista(false)}
                aria-pressed={!vistaCalendario}
                className={cn("flex-1 min-w-0 flex items-center justify-center gap-1.5 min-h-[44px] text-sm font-medium transition-all focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600",
                  !vistaCalendario ? "bg-gray-700 text-white" : "bg-white text-gray-600 hover:bg-gray-50")}
              >
                <List size={15} className="max-[399px]:hidden flex-shrink-0" /> Lista
              </button>
              <button
                onClick={() => elegirVista(true)}
                aria-pressed={vistaCalendario}
                className={cn("flex-1 min-w-0 flex items-center justify-center gap-1.5 min-h-[44px] text-sm font-medium border-l border-gray-300 transition-all focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-600",
                  vistaCalendario ? "bg-gray-700 text-white" : "bg-white text-gray-600 hover:bg-gray-50")}
              >
                <LayoutGrid size={15} className="max-[399px]:hidden flex-shrink-0" /> Calendario
              </button>
            </div>
            <button
              onClick={irACajaImprimir}
              className="flex-shrink-0 flex items-center justify-center gap-1 min-h-[44px] px-3 rounded-xl text-sm font-medium border border-sky-200 text-sky-700 hover:bg-sky-50"
              aria-label="Ir a imprimir y al informe para el médico, al final de la página"
            >
              {/* Texto corto para que quepa «Calendario» a 320 px; el informe del médico está en esa misma caja */}
              <Printer size={16} className="max-[399px]:hidden flex-shrink-0" /> Ir a imprimir <span aria-hidden>↓</span>
            </button>
          </div>

          {/* Navegador de meses: en Lista y en el Diario (el calendario tiene sus propias flechas) */}
          {!calPantalla && (
            <div className="flex items-start gap-2">
              <button
                onClick={() => moverVentana(-1)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-beige-200 text-gray-600 hover:bg-beige-50"
                aria-label={numMeses === 1 ? "Mes anterior" : `${numMeses} meses anteriores`}
              >
                <ChevronLeft size={22} />
              </button>
              <div className="flex-1 min-w-0 text-center space-y-1">
                <p className="font-semibold text-gray-800 leading-tight pt-0.5">{etiquetaVentana(mesIni, mesFin)}</p>
                <div className="flex items-center justify-center gap-x-3 gap-y-1 flex-wrap">
                  <SelectorPeriodo etiqueta="Meses" valor={periodoIdx} onCambiar={seleccionarPeriodo} />
                  {!esMesActual && (
                    <button onClick={volverAEsteMes} className="text-sm text-sky-700 underline min-h-[44px]">
                      Volver a este mes
                    </button>
                  )}
                </div>
              </div>
              <button
                onClick={() => moverVentana(1)}
                disabled={!puedeAvanzar}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-beige-200 text-gray-600 hover:bg-beige-50 disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label={numMeses === 1 ? "Mes siguiente" : `${numMeses} meses siguientes`}
              >
                <ChevronRight size={22} />
              </button>
            </div>
          )}
        </div>

        {errorAccion && <p role="alert" className="text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{errorAccion}</p>}

        {/* Contenido */}
        {cargando && !yaCargado ? (
          <p className="text-gray-400 text-center py-12">Cargando...</p>
        ) : (
          <div className={cn("print:pt-2 transition-opacity", cargando && "opacity-60")} aria-busy={cargando}>
            {vistaCalendario ? (
              <>
                {/* Pantalla: un mes, pastillas por día y panel del día al tocarlo */}
                {tab !== "diario" && (
                  <div className="space-y-3 print:hidden">
                    {tab === "mediciones" && errorMediciones && (
                      <p role="alert" className="text-sm font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{errorMediciones} Comprueba la conexión y recarga la página.</p>
                    )}
                    {tab === "mediciones" && !medicionesCargadas && !errorMediciones && (
                      <p className="text-sm text-gray-500">Cargando mediciones...</p>
                    )}
                    <CalendarioPantalla
                      tab={tab} mes={mesCal} hoy={hoy}
                      estado={estadoDelDia}
                      seleccionado={diaSel}
                      onSeleccionar={(f) => setDiaSel(diaSel === f ? null : f)}
                      onMes={moverMesCal}
                      onEsteMes={volverAEsteMes}
                      puedeAvanzar={mesCal < ultimoMesPosible}
                    />
                    {diaSel && diaSel.startsWith(mesCal) && (
                      <PanelDia
                        key={`${diaSel}-${tab}`}
                        fecha={diaSel} hoy={hoy} tab={tab}
                        tareasDia={tareasPorFecha[diaSel] ?? []}
                        citasDia={citasPorFecha[diaSel] ?? []}
                        medicionesDia={medicionesPorFecha[diaSel] ?? []}
                        meds={meds}
                        accionesTarea={accionesTarea} accionesCita={accionesCita} accionesMedicion={accionesMedicion}
                        onToggleToma={toggleToma}
                        onDia={moverDia}
                        onCerrar={() => setDiaSel(null)}
                        puedeSiguiente={sumarDias(diaSel, 1).slice(0, 7) <= ultimoMesPosible}
                      />
                    )}
                  </div>
                )}
                {/* Impresión: los meses del período en A4 horizontal, como antes */}
                <div className="hidden print:block">
                  {tab === "tareas"     && <CalendarioTareas tareas={tareas} calDesde={mesIni} calHasta={mesFin} titulo={tituloCal} />}
                  {tab === "medicacion" && <CalendarioMedicacion meds={meds} calDesde={mesIni} calHasta={mesFin} titulo={tituloCal} />}
                  {tab === "citas"      && <CalendarioCitas citas={citas} calDesde={mesIni} calHasta={mesFin} titulo={tituloCal} />}
                  {tab === "mediciones" && (errorMediciones || !medicionesCargadas
                    ? <p className="text-base font-semibold">No se han podido cargar las mediciones: recarga la página y vuelve a imprimir.</p>
                    : <CalendarioMediciones mediciones={medicionesPeriodo} calDesde={mesIni} calHasta={mesFin} titulo={tituloCal} />)}
                </div>
                {tab === "diario"     && <SeccionDiario desde={desde} hasta={hasta} />}
              </>
            ) : (
              <>
                {tab === "tareas"     && <SeccionTareas tareas={tareas} claveRango={`${desde}-${hasta}`}
                  acciones={accionesTarea}
                  onDescartarAntes={descartarVarias} />}
                {tab === "medicacion" && <SeccionMedicacion meds={meds} desde={desde} hasta={hasta} onToggleToma={toggleToma} />}
                {tab === "citas"      && <SeccionCitas citas={citas} claveRango={`${desde}-${hasta}`}
                  acciones={accionesCita} />}
                {tab === "mediciones" && <SeccionMediciones mediciones={medicionesPeriodo} claveRango={`${desde}-${hasta}`}
                  cargado={medicionesCargadas} error={errorMediciones} acciones={accionesMedicion} />}
                {tab === "diario"     && <SeccionDiario desde={desde} hasta={hasta} />}
              </>
            )}
          </div>
        )}

        {/* Imprimir o llevar al médico — al final, para que arriba se vea antes lo importante */}
        <section id="imprimir" className="no-print scroll-mt-4 bg-sky-50 border border-sky-100 rounded-2xl p-4 space-y-3" aria-labelledby="imprimir-titulo">
          <h2 id="imprimir-titulo" tabIndex={-1} className="font-semibold text-gray-800 outline-none">Imprimir o llevar al médico</h2>
          {/* Informe para el médico (todo junto en una hoja) */}
          <Link
            href="/informe"
            className="w-full flex items-center justify-center gap-2 min-h-[48px] rounded-xl bg-sky-600 text-white font-semibold text-sm"
          >
            📄 Preparar informe para el médico
          </Link>
          <p className="text-sm text-gray-700 -mt-1">Resumen de todo en una hoja.</p>
          {calPantalla ? (
            // En el calendario se ve un mes; aquí se elige cuántos salen en papel (acabando en el que se ve)
            <div className="space-y-1">
              <SelectorPeriodo etiqueta="Cuántos meses imprimir" valor={periodoIdx} onCambiar={seleccionarPeriodo} />
              <p className="text-sm text-gray-600">
                Salen: <span className="font-semibold text-gray-800">{etiquetaVentana(mesIni, mesFin)}</span>, un mes por hoja.
              </p>
            </div>
          ) : (
            <p className="text-sm text-gray-600">
              Se imprime lo que ves: <span className="font-semibold text-gray-800">{etiquetaVentana(mesIni, mesFin)}</span>.
            </p>
          )}
          <button
            onClick={() => window.print()}
            className="w-full flex items-center justify-center gap-2 min-h-[48px] rounded-xl border-2 border-sky-300 bg-white text-sky-700 hover:bg-sky-100 transition-colors font-medium text-sm"
          >
            <Printer size={18} />
            {calPantalla ? "Imprimir calendario (A4 horizontal)" : "Imprimir / Guardar como PDF"}
          </button>
          <p className="text-sm text-gray-700 -mt-1">Solo lo que ves en esta pestaña.</p>
        </section>
      </div>

      {/* Corregir una medición desde el Historial (el mismo formulario que en Mediciones) */}
      <ModalMedicion
        abierto={medEditando !== null}
        onCerrar={() => setMedEditando(null)}
        onGuardar={(datos) => medEditando ? editarMedicion(medEditando.id, datos) : Promise.resolve(false)}
        medicionInicial={medEditando}
        sesion={sesionMed}
        personasPrevias={Array.from(new Set(todasMediciones.map((x) => x.persona))).filter(Boolean)}
        tipoInicial={medEditando?.tipo}
      />
    </>
  );
}
