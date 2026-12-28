"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { FileText } from "lucide-react";
import { MedicacionSection } from "@/components/hoy/MedicacionSection";
import { TareasSection } from "@/components/hoy/TareasSection";
import { CitasSection } from "@/components/hoy/CitasSection";
import { MedicionesSection } from "@/components/hoy/MedicionesSection";
import { DiarioSection } from "@/components/hoy/DiarioSection";
import { TarjetaGuia } from "@/components/hoy/TarjetaGuia";
import { AvisoGrupo } from "@/components/layout/AvisoGrupo";

function LinkHistorial({ href, texto, claseColor }: { href: string; texto: string; claseColor: string }) {
  return (
    <Link
      href={href}
      className={`mt-4 flex items-center justify-center gap-2 w-full py-3 rounded-2xl border border-dashed text-sm font-medium hover:bg-white/60 active:scale-95 transition-all ${claseColor}`}
    >
      <FileText size={15} />
      {texto}
    </Link>
  );
}

function useFechaHoy() {
  const diasSemana = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
  const meses = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
  // La fecha se calcula en el navegador (no en el servidor al compilar): así no hay errores de hidratación
  // y siempre sale el día local del usuario.
  const [texto, setTexto] = useState("");
  useEffect(() => {
    const ahora = new Date();
    setTexto(`${diasSemana[ahora.getDay()]}, ${ahora.getDate()} de ${meses[ahora.getMonth()]}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return texto;
}

// Página Hoy sin scroll (tanda 3, 28-dic-2026, boceto aprobado por Fran):
// - las 4 secciones salen plegadas con su resumen y solo hay una abierta a la vez;
// - al entrar (primeros 10 s) se abre sola la de más prioridad con algo urgente (toma sin marcar o cita hoy);
// - no se recuerda qué quedó abierto; los enlaces /#medicacion, #tareas… abren esa tarjeta.
type Seccion = "medicacion" | "tareas" | "citas" | "mediciones" | "diario";
const SECCIONES: Seccion[] = ["medicacion", "tareas", "citas", "mediciones", "diario"];
const ORDEN_URGENCIA: Seccion[] = ["medicacion", "citas"];
const ALTO_CABECERA = 80; // la cabecera fija de arriba tapa unos 70 px
const PLAZO_AUTO_MS = 10_000; // tiempo tras entrar en el que aún se puede abrir sola una tarjeta urgente

function seccionDelHash(): Seccion | null {
  const h = window.location.hash.replace("#", "") as Seccion;
  return SECCIONES.includes(h) ? h : null;
}

export default function HoyPage() {
  const fechaTexto = useFechaHoy();
  const [abierta, setAbierta] = useState<Seccion | null>(null);
  // Si la persona ya ha abierto o cerrado algo (o llegó por un enlace con #), no se abre nada solo
  const yaElegida = useRef(false);
  // La que se abrió sola: en grupo cada sección carga por su cuenta, así que durante PLAZO_AUTO_MS
  // una de más prioridad (Medicación antes que Citas) puede sustituirla
  const abiertaSola = useRef<Seccion | null>(null);
  const montadaEn = useRef(0);
  const urgentes = useRef<Partial<Record<Seccion, boolean>>>({});
  useEffect(() => { montadaEn.current = Date.now(); }, []);
  // Tras abrir una tarjeta: «siempre» = bajar hasta ella (enlace con #); «si-tapada» = solo si su título quedó tapado
  const [desplazar, setDesplazar] = useState<{ id: Seccion; modo: "siempre" | "si-tapada" } | null>(null);

  useEffect(() => {
    if (!desplazar) return;
    const el = document.getElementById(desplazar.id);
    if (el && (desplazar.modo === "siempre" || el.getBoundingClientRect().top < ALTO_CABECERA)) {
      el.scrollIntoView({ block: "start", behavior: desplazar.modo === "siempre" ? "auto" : "smooth" });
    }
    setDesplazar(null);
  }, [desplazar, abierta]);

  // Enlaces con # (desde la Guía o la bienvenida): abrir esa tarjeta y bajar hasta ella
  useEffect(() => {
    const abrirDesdeHash = () => {
      const s = seccionDelHash();
      if (!s) return;
      yaElegida.current = true;
      setAbierta(s);
      setDesplazar({ id: s, modo: "siempre" });
      // Se quita el # de la dirección: así, si se pliega y se vuelve a pulsar el mismo enlace, salta otra vez
      history.replaceState(history.state, "", window.location.pathname + window.location.search);
    };
    abrirDesdeHash();
    window.addEventListener("hashchange", abrirDesdeHash);
    return () => window.removeEventListener("hashchange", abrirDesdeHash);
  }, []);

  const alternar = useCallback((s: Seccion) => {
    yaElegida.current = true;
    setAbierta((prev) => (prev === s ? null : s));
    setDesplazar({ id: s, modo: "si-tapada" });
  }, []);

  const avisoUrgente = useCallback((s: Seccion, urgente: boolean) => {
    urgentes.current[s] = urgente;
    if (yaElegida.current) return;
    // Solo al entrar: pasado el plazo (p. ej. la app abierta horas en una tablet) ya no se abre nada solo
    if (montadaEn.current && Date.now() - montadaEn.current > PLAZO_AUTO_MS) { yaElegida.current = true; return; }
    const primera = ORDEN_URGENCIA.find((x) => urgentes.current[x]);
    if (!primera) return;
    const actual = abiertaSola.current;
    if (actual === null || ORDEN_URGENCIA.indexOf(primera) < ORDEN_URGENCIA.indexOf(actual)) {
      abiertaSola.current = primera;
      setAbierta(primera);
    }
  }, []);

  // Funciones estables por sección (useMemo) para no repetir avisos en cada render
  const props = useMemo(() => {
    const de = (s: Seccion) => ({ onAlternar: () => alternar(s), onUrgente: (u: boolean) => avisoUrgente(s, u) });
    return { medicacion: de("medicacion"), tareas: de("tareas"), citas: de("citas"), mediciones: de("mediciones"), diario: de("diario") };
  }, [alternar, avisoUrgente]);

  return (
    <div>
      {/* Banda compacta: continúa el degradado de la cabecera. 100vw real con el truco CSS para salir del contenedor.
          (La foto public/hero-cuidado.jpg ya no se usa aquí; se conserva por si se quiere recuperar.) */}
      <div
        style={{ width: "100vw", marginLeft: "calc(-50vw + 50%)" }}
        className="-mt-6 mb-3 bg-gradient-to-r from-warm-600 to-warm-300 rounded-b-3xl"
      >
        <div className="max-w-2xl mx-auto px-4 pt-1 pb-3">
          <h1 className="text-2xl font-bold text-white tracking-tight drop-shadow-sm">
            Cuidador Familiar
          </h1>
          <p className="text-white/90 text-sm font-medium mt-0.5 drop-shadow-sm first-letter:uppercase">
            {fechaTexto || "\u00a0"}
          </p>
        </div>
      </div>

      <AvisoGrupo enHoy />
      <TarjetaGuia />

      {/* Compacto (28-dic): en un móvil de ~390 px caben las 5 tarjetas sin bajar */}
      <div className="space-y-2">
        <div id="medicacion" className="scroll-mt-20 bg-sky-50 rounded-3xl px-4 py-2.5 border border-sky-100">
          <MedicacionSection abierta={abierta === "medicacion"} {...props.medicacion} />
          {abierta === "medicacion" && (
            <LinkHistorial href="/historial?tab=medicacion" texto="Ver historial de medicación"
              claseColor="border-sky-300 text-sky-600" />
          )}
        </div>

        <div id="tareas" className="scroll-mt-20 bg-sage-50 rounded-3xl px-4 py-2.5 border border-sage-100">
          <TareasSection abierta={abierta === "tareas"} {...props.tareas} />
          {abierta === "tareas" && (
            <LinkHistorial href="/historial?tab=tareas" texto="Ver historial de tareas"
              claseColor="border-sage-300 text-sage-600" />
          )}
        </div>

        <div id="citas" className="scroll-mt-20 bg-amber-50 rounded-3xl px-4 py-2.5 border border-amber-100">
          <CitasSection abierta={abierta === "citas"} {...props.citas} />
          {abierta === "citas" && (
            <LinkHistorial href="/historial?tab=citas" texto="Ver historial de citas"
              claseColor="border-amber-300 text-amber-700" />
          )}
        </div>

        <div id="mediciones" className="scroll-mt-20 bg-rose-50 rounded-3xl px-4 py-2.5 border border-rose-100">
          <MedicionesSection abierta={abierta === "mediciones"} {...props.mediciones} />
          {abierta === "mediciones" && (
            <LinkHistorial href="/mediciones" texto="Ver todas las mediciones y su evolución"
              claseColor="border-rose-200 text-rose-600" />
          )}
        </div>

        <div id="diario" className="scroll-mt-20 bg-violet-50 rounded-3xl px-4 py-2.5 border border-violet-100">
          <DiarioSection abierta={abierta === "diario"} {...props.diario} />
          {abierta === "diario" && (
            <LinkHistorial href="/historial?tab=diario" texto="Ver todo el diario"
              claseColor="border-violet-300 text-violet-700" />
          )}
        </div>
      </div>
    </div>
  );
}
