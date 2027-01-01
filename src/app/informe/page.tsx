"use client";
import { Fragment, useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { getSesion } from "@/hooks/useGrupo";
import { supabase } from "@/lib/supabase";
import { useMediciones } from "@/hooks/useMediciones";
import { useIncidencias } from "@/hooks/useIncidencias";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { fromDb as medFromDb } from "@/hooks/useMedicacion";
import { fromDb as citaFromDb } from "@/hooks/useCitas";
import { fromDb as tareaFromDb } from "@/hooks/useTareas";
import { cn, fechaLocal } from "@/lib/utils";
import { sumarDiasStr, aFecha } from "@/lib/repeticion";
import { resumirTomas, pocasMarcadas, resumirMediciones, type ResumenTomas } from "@/lib/informe";
import { TIPOS_MEDICION, ORDEN_TIPOS as ORDEN_MEDICIONES, formatearValor } from "@/lib/mediciones";
import { TIPOS_INCIDENCIA, recuentoIncidencias } from "@/lib/incidencias";
import { evaluarMedicion, rangosDe, tieneRangosPropios, AVISO_ORIENTATIVO } from "@/lib/avisosMedicion";
import { useRangosMedicion } from "@/hooks/useRangosMedicion";
import { useMiembros } from "@/hooks/useMiembros";
import { PestanasPersona } from "@/components/mediciones/PestanasPersona";
import { elegirPersonas, pestanaDe, nombresOtros, claveDe, CLAVE_CUIDADA, CLAVE_YO, type Pestana } from "@/lib/personasMedicion";
import { duenoDe, miNombreEnEsteMovil, paraMio, PARA_CUIDADA, PARA_YO } from "@/lib/paraQuien";
import { calcularTramos, cambiosMedicacion, hayComparacion, inicioGrafico, textoCambio, medicacionDelDia, textoDelDia, periodoMed } from "@/lib/tramosMedicacion";
import { AvisoPasarAMias } from "@/components/mediciones/AvisoPasarAMias";
import { guardarDuenoPastillas } from "@/hooks/useMedicacionTodas";
import { GraficoMedicion } from "@/components/mediciones/GraficoMedicion";
import { TramosMedicacion } from "@/components/mediciones/TramosMedicacion";
import type { Cita, Medicacion, PerfilFamiliar, Tarea } from "@/types";

// Informe para la cita (tanda 3, 28-dic-2026): una o dos hojas A4 para llevar al médico
// (o a quien valora la dependencia). Solo lee lo apuntado; las preguntas se guardan en el móvil.

type Periodo = "mes" | "tres" | "cita";
type Seccion = "medicacion" | "mediciones" | "diario" | "citas" | "tareas";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fechaLarga = (f: string) => { const d = aFecha(f); return `${d.getDate()} de ${MESES[d.getMonth()]} de ${d.getFullYear()}`; };
const fechaCorta = (f: string) => { const d = aFecha(f); return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
const conDia = (f: string) => { const t = `${DIAS[aFecha(f).getDay()]} ${fechaCorta(f)}`; return t[0].toUpperCase() + t.slice(1); };
const MAX_FILAS_MEDICIONES = 30;
const MAX_FUERA = 20;
const MAX_TAREAS = 15;

function Casilla({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activa}
      className={cn("min-h-[44px] px-3 rounded-xl border text-sm font-medium",
        activa ? "bg-sky-600 text-white border-sky-600" : "bg-white border-beige-200 text-gray-700")}
    >
      {activa ? "✓ " : ""}{children}
    </button>
  );
}

function Apartado({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    // Sin «no partir» en el apartado entero: uno de ¾ de hoja saltaba y dejaba medio folio en blanco
    <section>
      <h2 className="break-after-avoid text-base font-bold text-gray-900 border-b border-gray-300 pb-1 mb-2 mt-5 print:mt-3">{titulo}</h2>
      {children}
    </section>
  );
}

function FilaGrupo({ texto }: { texto: string }) {
  return <tr><td colSpan={3} className="pt-2 pb-0.5 text-xs font-semibold text-gray-700 uppercase tracking-wide">{texto}</td></tr>;
}

function FilaToma({ r, hoy, propias }: { r: ResumenTomas; hoy: string; propias?: boolean }) {
  // Siempre desde cuándo y, si ya terminó, hasta cuándo (pedido por Fran, 1-ene-2027: «del 22 nov al 11 dic»)
  const periodo = periodoMed(r.med, hoy);
  return (
    <tr className="border-t border-gray-200 align-top">
      <td className="py-1.5 pr-2">
        <b>{r.med.nombre}</b>
        <span className="block text-xs text-gray-600">{periodo[0].toUpperCase() + periodo.slice(1)}</span>
      </td>
      <td className="py-1.5 pr-2">{r.med.dosis}{r.med.dosis ? " · " : ""}{r.med.horas.join(", ")}</td>
      <td className="py-1.5">
        {r.esperadas === 0 ? "—" : `${r.marcadas} de ${r.esperadas}`}
        {pocasMarcadas(r) && <span className="block text-xs text-gray-600">{propias ? "Puede que se tomaran sin marcar" : "Puede que se dieran sin marcar"}</span>}
      </td>
    </tr>
  );
}

export default function InformePage() {
  const [sesion] = useState(getSesion);
  const hoy = fechaLocal();
  const [perfil, setPerfil] = useState<Partial<PerfilFamiliar> | null>(null);
  const [todasMeds, setMeds] = useState<Medicacion[]>([]);
  const [todasCitas, setCitas] = useState<Cita[]>([]);
  const [miNombre, setMiNombre] = useState<string | null>(null);
  const [tareas, setTareas] = useState<Tarea[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [citaId, setCitaId] = useState<string | null>(null);
  const { mediciones, error: errorMediciones } = useMediciones();
  const { rangos } = useRangosMedicion();
  const { incidencias, error: errorDiario } = useIncidencias();
  // Pestañas por persona: la cuidada (informe completo), yo u otra persona (solo sus mediciones)
  const [pestana, setPestana] = useState<Pestana>("cuidada");
  const [otro, setOtro] = useState<string | null>(null);
  const miembros = useMiembros();
  const [preguntasCuidada, setPreguntasCuidada] = useLocalStorage<string>("cf_preguntas_medico", "");
  // Las preguntas de cada persona aparte: las del médico de la madre no deben salir en la hoja del cuidador
  const [preguntasOtras, setPreguntasOtras] = useLocalStorage<Record<string, string>>("cf_preguntas_medico_personas", {});
  const [nombrePropio, setNombrePropio] = useLocalStorage<string>("cf_informe_nombre_propio", "");
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const [incluir, setIncluir] = useState<Record<Seccion, boolean>>({ medicacion: true, mediciones: true, diario: true, citas: true, tareas: false });

  useEffect(() => {
    try { setPerfil(JSON.parse(localStorage.getItem("cf_perfil") ?? "null")); } catch { setPerfil(null); }
    const q = new URLSearchParams(window.location.search);
    const id = q.get("cita");
    setCitaId(id);
    if (id) setPeriodo("cita");
    const p = q.get("pestana");
    if (p === "yo" || p === "otros") setPestana(p);
    if (q.get("persona")) setOtro(q.get("persona"));
    setMiNombre(miNombreEnEsteMovil());
  }, []);

  // Se carga todo una vez (medicación entera, citas y tareas de un año): el período se filtra en pantalla
  useEffect(() => {
    const haceUnAno = sumarDiasStr(hoy, -366);
    if (!sesion) {
      const leer = <T,>(k: string): T[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
      setMeds(leer<Medicacion>("cf_medicaciones"));
      setCitas(leer<Cita>("cf_citas"));
      setTareas(leer<Tarea>("cf_tareas"));
      setCargando(false);
      return;
    }
    (async () => {
      const g = sesion.grupoId;
      const [m, c, t] = await Promise.all([
        supabase.from("medicaciones").select("*").eq("grupo_id", g),
        supabase.from("citas").select("*").eq("grupo_id", g).gte("fecha", haceUnAno),
        supabase.from("tareas").select("*").eq("grupo_id", g).gte("fecha", haceUnAno).lte("fecha", hoy),
      ]);
      if (m.error || c.error || t.error) setError("carga");
      setMeds((m.data ?? []).map(medFromDb));
      setCitas((c.data ?? []).map(citaFromDb));
      setTareas((t.data ?? []).map(tareaFromDb));
      setCargando(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sesion?.grupoId]);

  // Camino B: cada informe lleva solo las pastillas y citas de su dueño (la persona cuidada o yo).
  // «Otros» solo tiene mediciones. Las de otro miembro del grupo salen en el informe de su móvil.
  const duenoPestana = pestana === "cuidada" ? PARA_CUIDADA : pestana === "yo" ? PARA_YO : null;
  const meds = todasMeds.filter((m) => duenoDe(m.para, miNombre) === duenoPestana);
  const citas = todasCitas.filter((c) => duenoDe(c.para, miNombre) === duenoPestana);
  const citaElegida = citaId ? todasCitas.find((c) => c.id === citaId) : undefined;
  // Si se viene desde una cita propia («Preparar informe para esta cita»), se abre el informe de «Yo»
  const citaEsMia = !!citaElegida && duenoDe(citaElegida.para, miNombre) === PARA_YO;
  useEffect(() => { if (citaEsMia) setPestana("yo"); }, [citaEsMia]);
  // «Desde la última cita»: la última que se hizo (marcada como realizada); si no hay ninguna marcada,
  // la última anterior a hoy. Si se viene desde una cita, mejor una del mismo médico o lugar.
  const pasadas = [...citas].filter((c) => c.fecha < hoy).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const hechas = pasadas.filter((c) => c.realizada);
  const delMismo = citaElegida ? hechas.find((c) => c.titulo.trim().toLowerCase() === citaElegida.titulo.trim().toLowerCase()) : undefined;
  const ultimaCita = delMismo ?? hechas[0] ?? pasadas[0];
  const personal = pestana !== "cuidada";
  // «Yo» tiene ya pastillas y citas (camino B); «Otros» sigue siendo solo mediciones
  // En «Yo», solo si se ha apuntado algo «Para mí»: si no, el médico leería «No hay medicación apuntada»
  // y podría creer que el cuidador no toma nada (revisión de código 30-dic). Entonces queda como antes.
  const hayAlgoMio = todasMeds.some((m) => duenoDe(m.para, miNombre) === PARA_YO) || todasCitas.some((c) => duenoDe(c.para, miNombre) === PARA_YO);
  const conMedicacion = pestana === "cuidada" || (pestana === "yo" && hayAlgoMio);
  const periodoReal: Periodo = pestana === "otros" && periodo === "cita" ? "mes" : periodo;
  const desde = periodoReal === "mes" ? sumarDiasStr(hoy, -29)
    : periodo === "tres" ? sumarDiasStr(hoy, -89)
    : ultimaCita ? ultimaCita.fecha : sumarDiasStr(hoy, -29);

  const nombreFamiliar = perfil?.nombre?.trim() || "";
  const familiar = nombreFamiliar || "Mi familiar";

  // Mediciones de UNA persona. El perfil no se comparte en el grupo: si solo se miraba el nombre del perfil
  // de este móvil, a la hermana sin perfil le salía «no hay mediciones» (revisión en frío 28-dic).
  // (30-dic) Ahora por pestañas, con la misma regla que /mediciones (elegirPersonas mira quién se apunta más si no hay perfil)
  const quien = elegirPersonas(nombreFamiliar, mediciones, sesion?.miNombre ?? null, miembros);
  const otros = nombresOtros(mediciones, quien);
  const otroActivo = otro && otros.includes(otro) ? otro : otros[0] ?? null;
  const personaInforme = pestana === "cuidada" ? quien.familiar : pestana === "yo" ? quien.yo : otroActivo ?? "";
  const nombreHoja = pestana === "yo" ? (nombrePropio.trim() || (quien.yo !== "Yo" ? quien.yo : "")) : personaInforme;
  const medicionesPeriodo = mediciones.filter((m) =>
    pestanaDe(m, quien) === pestana && (pestana !== "otros" || m.persona === otroActivo) && m.fecha >= desde && m.fecha <= hoy);
  // Aviso «¿buscas otras mediciones?»: si en esta pestaña hay pocas (0-2) en el período y otra persona tiene más,
  // se dice dónde están (aviso de Fran 30-dic: preparaba su informe en la pestaña de su madre y solo veía una).
  const sugerida = (() => {
    const aqui = medicionesPeriodo.length;
    if (aqui > 2) return null;
    const cuenta = new Map<string, { pestana: Pestana; persona: string | null; n: number }>();
    for (const m of mediciones) {
      if (m.fecha < desde || m.fecha > hoy) continue;
      const t = pestanaDe(m, quien);
      const persona = t === "otros" ? m.persona : null;
      if (t === pestana && (t !== "otros" || persona === otroActivo)) continue;
      const k = `${t}|${persona ?? ""}`;
      const c = cuenta.get(k) ?? { pestana: t, persona, n: 0 };
      c.n += 1; cuenta.set(k, c);
    }
    const mejor = Array.from(cuenta.values()).sort((x, y) => y.n - x.n)[0];
    return mejor && mejor.n > aqui ? mejor : null;
  })();
  // Clave fija de la persona del informe: «Yo» sigue siendo «Yo» al entrar en un grupo (revisión de código 30-dic)
  const claveInforme = pestana === "cuidada" ? CLAVE_CUIDADA : pestana === "yo" ? CLAVE_YO : otroActivo ?? "";
  const sinPersona = personal && !claveInforme; // «Otros» sin nadie: no hay dónde guardar preguntas
  const preguntas = personal ? preguntasOtras[claveInforme] ?? "" : preguntasCuidada;
  const setPreguntas = (t: string) => { if (sinPersona) return; if (personal) setPreguntasOtras((p) => ({ ...p, [claveInforme]: t })); else setPreguntasCuidada(t); };
  const tiposConDatos = ORDEN_MEDICIONES.filter((t) => medicionesPeriodo.some((m) => m.tipo === t));
  const filasMediciones = (() => {
    const filas = new Map<string, Record<string, string>>();
    for (const m of [...medicionesPeriodo].sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))) {
      const k = `${m.fecha} ${m.hora}`;
      const f = filas.get(k) ?? {};
      f[m.tipo] = f[m.tipo] ? `${f[m.tipo]} / ${formatearValor(m)}` : formatearValor(m);
      filas.set(k, f);
    }
    return Array.from(filas.entries());
  })();
  // Las 30 últimas: con 3 meses y dos tomas al día la tabla ocupaba varias hojas
  const filasVisibles = filasMediciones.slice(-MAX_FILAS_MEDICIONES);
  // Cambios de medicación entre las filas de la tabla (revisión de uso: el médico tenía que cruzar las fechas a mano)
  // Columna «Medicación ese día» (pedido por Fran, 1-ene-2027: ver qué se tomó el día de cada medición)
  const conDelDia = conMedicacion && meds.length > 0;
  // En «Yo» sin pastillas propias: ¿alguna de las de la persona cuidada es mía? (se apuntaron antes de poder elegir)
  const medsCuidada = todasMeds.filter((m) => duenoDe(m.para, miNombre) === PARA_CUIDADA);
  const ofrecerPasar = pestana === "yo" && !hayAlgoMio && medsCuidada.length > 0
    && mediciones.some((m) => pestanaDe(m, quien) === "yo");
  const pasarAMias = async (ids: string[]) => {
    const para = paraMio(miNombre);
    const ok = await guardarDuenoPastillas(ids, para);
    if (ok) setMeds((p) => p.map((m) => (ids.includes(m.id) ? { ...m, para } : m)));
    return ok;
  };
  const cambiosTabla = conMedicacion && meds.length && filasVisibles.length
    ? cambiosMedicacion(meds, filasVisibles[0][0].slice(0, 10), hoy) : [];
  // Tomas fuera de sus cifras de referencia (tensión, azúcar, saturación), de la más reciente a la más antigua
  const rangosInforme = rangosDe(rangos, claveInforme);
  const fueraDeRango = [...medicionesPeriodo]
    .sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`))
    .map((m) => ({ m, a: evaluarMedicion(m, rangosDe(rangos, claveDe(m, quien))) }))
    .filter((x) => x.a);

  // Mediciones y cambios de medicación (1-ene-2027): por tipo, solo si hay mediciones en dos etapas o más
  const comparaciones = conMedicacion && meds.length
    ? tiposConDatos
      .map((tipo) => {
        // Desde la primera medición (como en /mediciones): un cambio anterior no se ve en el gráfico y su número 💊 despistaba
        const del = medicionesPeriodo.filter((m) => m.tipo === tipo);
        // …y desde el primer punto que se ve en el gráfico (solo enseña los 30 últimos)
        const primera = inicioGrafico(del, hoy);
        return { tipo, tramos: calcularTramos(meds, del.filter((m) => m.fecha >= primera), primera, hoy) };
      })
      .filter((x) => hayComparacion(x.tramos))
    : [];

  const tomas = resumirTomas(meds, desde, hoy);
  const tomaAhora = tomas.filter((r) => r.activa);
  const yaNoToma = tomas.filter((r) => !r.activa);
  const diario = incidencias.filter((i) => i.fecha >= desde && i.fecha <= hoy)
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`));
  const citasPeriodo = citas.filter((c) => c.fecha >= desde && c.fecha < hoy).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const proximas = citas.filter((c) => c.fecha >= hoy && !c.realizada)
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`)).slice(0, 5);
  const tareasPeriodo = tareas.filter((t) => t.fecha >= desde && t.fecha <= hoy);
  const tareasHechas = tareasPeriodo.filter((t) => t.completada).length;
  const tareasDescartadas = tareasPeriodo.filter((t) => !t.completada && t.descartada).length;
  const sinHacer = tareasPeriodo.filter((t) => !t.completada && !t.descartada);

  // Un fallo de carga NO debe imprimirse como «no hay nada»: el médico creería que no se ha medido ni dado nada
  const fallo = error || errorMediciones || errorDiario;

  const alternar = (s: Seccion) => setIncluir((p) => ({ ...p, [s]: !p[s] }));

  return (
    <>
      <style>{`@media print { @page { size: A4 portrait; margin: 12mm; } main { padding: 0 !important; min-height: 0 !important; } }`}</style>

      {/* ── Controles (no salen al imprimir) ── */}
      <div className="print:hidden space-y-4 mb-6">
        <p className="text-gray-700">
          Prepara una hoja con lo apuntado para enseñársela al médico (o a quien valore la dependencia). Puedes imprimirla o guardarla como PDF.
        </p>
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">¿De quién es el informe?</p>
          <PestanasPersona personas={quien} pestana={pestana} onPestana={setPestana} otros={otros} otro={otroActivo} onOtro={setOtro} enInforme />
          {personal && (
            <p className="text-sm text-gray-600 mt-2">
              {pestana === "yo" && hayAlgoMio
                ? `Tu informe lleva tus pastillas, tus citas, tus mediciones y tus preguntas (lo que apuntaste «Para mí»). El diario y las tareas son de ${quien.familiar} y salen en su informe.`
                : pestana === "yo"
                ? `Tu informe lleva tus mediciones y tus preguntas. Si apuntas tus pastillas o tus citas «Para mí», también saldrán aquí. La medicación, el diario y las citas de ${quien.familiar} salen en su informe.`
                : `Este informe lleva solo las mediciones${otroActivo ? ` de ${otroActivo}` : ""} y las preguntas. La medicación, el diario y las citas son de ${quien.familiar} y salen en su informe.`}
            </p>
          )}
        </div>
        {sugerida && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-900" role="status">
            <p className="text-sm leading-relaxed">
              {sugerida.pestana === "yo"
                ? `Tienes ${sugerida.n} ${sugerida.n === 1 ? "medición tuya" : "mediciones tuyas"} en este período. Salen en tu informe, no en este.`
                : `Hay ${sugerida.n} ${sugerida.n === 1 ? "medición" : "mediciones"} de ${sugerida.pestana === "cuidada" ? quien.familiar : sugerida.persona} en este período. Salen en su informe, no en este.`}
            </p>
            <button
              type="button"
              onClick={() => { setPestana(sugerida.pestana); if (sugerida.persona) setOtro(sugerida.persona); }}
              className="mt-2 min-h-[44px] px-4 rounded-xl bg-white border border-amber-400 font-semibold text-amber-900 hover:bg-amber-100"
            >
              {sugerida.pestana === "yo" ? "Ver mi informe" : `Ver el informe de ${sugerida.pestana === "cuidada" ? quien.familiar : sugerida.persona}`}
            </button>
          </div>
        )}
        {ofrecerPasar && (
          <AvisoPasarAMias meds={medsCuidada} cuidada={quien.familiar} hoy={hoy} onPasar={pasarAMias} />
        )}
        {pestana === "yo" && (
          <label className="block text-sm font-medium text-gray-700">
            Tu nombre en la hoja <span className="font-normal text-gray-500">(opcional)</span>
            <input type="text" value={nombrePropio} onChange={(e) => setNombrePropio(e.target.value)} placeholder="Ej.: Fran García"
              className="mt-1 w-full px-3 py-2.5 rounded-xl border border-beige-200 text-gray-800 text-base focus:outline-none focus:ring-2 focus:ring-sky-300" />
          </label>
        )}
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">¿Qué período?</p>
          <div className="flex gap-2 flex-wrap">
            <Casilla activa={periodoReal === "mes"} onClick={() => setPeriodo("mes")}>Último mes</Casilla>
            <Casilla activa={periodoReal === "tres"} onClick={() => setPeriodo("tres")}>3 meses</Casilla>
            {ultimaCita && conMedicacion && (
              <Casilla activa={periodoReal === "cita"} onClick={() => setPeriodo("cita")}>Desde la última cita ({fechaCorta(ultimaCita.fecha)})</Casilla>
            )}
          </div>
        </div>
        {conMedicacion && <div>
          <p className="text-sm font-medium text-gray-700 mb-2">¿Qué incluir?</p>
          <div className="flex gap-2 flex-wrap">
            <Casilla activa={incluir.medicacion} onClick={() => alternar("medicacion")}>Medicación</Casilla>
            <Casilla activa={incluir.mediciones} onClick={() => alternar("mediciones")}>Mediciones</Casilla>
            {!personal && <Casilla activa={incluir.diario} onClick={() => alternar("diario")}>Diario</Casilla>}
            <Casilla activa={incluir.citas} onClick={() => alternar("citas")}>Citas</Casilla>
            {!personal && <Casilla activa={incluir.tareas} onClick={() => alternar("tareas")}>Tareas</Casilla>}
          </div>
        </div>}
        <label className="block text-sm font-medium text-gray-700">
          Preguntas para {pestana === "yo" ? "tu" : "el"} médico <span className="font-normal text-gray-500">(se guardan en este móvil hasta que las borres)</span>
          <textarea
            value={preguntas}
            onChange={(e) => setPreguntas(e.target.value)}
            disabled={sinPersona}
            rows={4}
            placeholder={"Ej.: ¿Puede tomar el paracetamol con el Sintrom?\n¿Por qué duerme tan mal desde el cambio de pastilla?"}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-sky-300"
          />
        </label>
        <button
          onClick={() => window.print()}
          disabled={!!fallo || cargando}
          className="w-full min-h-[52px] disabled:opacity-50 flex items-center justify-center gap-2 rounded-xl bg-sky-600 text-white font-semibold active:scale-95 transition-transform"
        >
          <Printer size={20} aria-hidden /> Imprimir / Guardar como PDF
        </button>
        <p className="text-sm text-gray-600">Así se verá la hoja:</p>
      </div>

      {/* ── La hoja ── */}
      {fallo ? (
        <p role="alert" className="text-red-700 bg-red-50 border border-red-200 rounded-xl p-4 text-center">
          No se ha podido cargar todo lo apuntado, y la hoja saldría incompleta. Comprueba la conexión y recarga la página.
        </p>
      ) : cargando ? (
        <p className="text-gray-500 text-center py-12">Cargando…</p>
      ) : (
        <article className="bg-white rounded-2xl border border-beige-200 p-4 text-sm text-gray-800 print:border-0 print:p-0 print:rounded-none print:text-[11pt]">
          {/* div y no <header>: al imprimir, globals.css oculta todos los <header> (la cabecera de la app) */}
          <div>
            <h1 className="text-xl font-bold text-gray-900">
              {pestana === "yo" && hayAlgoMio ? (nombreHoja ? `Informe de ${nombreHoja}` : "Mi informe")
                : personal ? (nombreHoja ? `Mediciones de ${nombreHoja}` : "Mis mediciones")
                : `Informe de cuidados${nombreFamiliar ? `: ${nombreFamiliar}` : ""}`}
            </h1>
            <p className="text-gray-700 mt-1">Del {fechaLarga(desde)} al {fechaLarga(hoy)}</p>
            {conMedicacion && citaElegida && <p className="text-gray-700">Para la cita: {citaElegida.titulo}, {conDia(citaElegida.fecha).toLowerCase()} a las {citaElegida.hora}</p>}
            {!personal && (perfil?.edad || perfil?.diagnostico || perfil?.alergias) && (
              <ul className="mt-2 space-y-0.5">
                {perfil?.edad && <li><b>Edad:</b> {perfil.edad}</li>}
                {perfil?.diagnostico && <li><b>Diagnóstico:</b> {perfil.diagnostico}</li>}
                {perfil?.alergias && <li><b>Alergias:</b> {perfil.alergias}</li>}
              </ul>
            )}
          </div>

          <Apartado titulo="Preguntas para el médico">
            {preguntas.trim()
              ? <p className="whitespace-pre-line">{preguntas.trim()}</p>
              : <div className="h-24 border border-dashed border-gray-300 rounded-lg p-2 text-xs text-gray-500">Para escribir a mano en la consulta</div>}
          </Apartado>

          {!personal && incluir.diario && (
            <Apartado titulo="Diario de incidencias">
              {diario.length === 0 ? <p className="text-gray-600">Nada apuntado en el diario en este período.</p> : (
                <>
                  <p className="mb-1.5"><b>En total:</b> {recuentoIncidencias(diario)}.</p>
                  <ul className="space-y-1">
                    {diario.map((i) => (
                      <li key={i.id}>
                        <b>{conDia(i.fecha)}{i.hora ? `, ${i.hora}` : ""}:</b> {TIPOS_INCIDENCIA[i.tipo]?.nombre ?? "Otra cosa"}{i.texto ? `. ${i.texto}` : ""}
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Apartado>
          )}

          {conMedicacion && incluir.medicacion && (
            <Apartado titulo="Medicación">
              {tomas.length === 0 ? <p className="text-gray-600">No hay medicación apuntada en este período.</p> : (
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="text-xs text-gray-600"><th className="py-1 pr-2">Medicamento</th><th className="py-1 pr-2">Dosis y horas</th><th className="py-1">Marcadas en la app</th></tr>
                  </thead>
                  <tbody>
                    {tomaAhora.length > 0 && yaNoToma.length > 0 && <FilaGrupo texto="Toma ahora" />}
                    {tomaAhora.map((r) => <FilaToma key={r.med.id} r={r} hoy={hoy} propias={pestana === "yo"} />)}
                    {yaNoToma.length > 0 && <FilaGrupo texto="Ya no lo toma" />}
                    {yaNoToma.map((r) => <FilaToma key={r.med.id} r={r} hoy={hoy} propias={pestana === "yo"} />)}
                  </tbody>
                </table>
              )}
              {tomas.length > 0 && <p className="text-xs text-gray-600 mt-1">{pestana === "yo"
                ? "Tomas marcadas en la app como tomadas, hasta ayer. Una toma sin marcar no quiere decir que no se tomara."
                : "Tomas que alguien marcó en la app como dadas, hasta ayer. Una toma sin marcar no quiere decir que no se diera."}</p>}
            </Apartado>
          )}

          {incluir.mediciones && comparaciones.length > 0 && (
            <Apartado titulo="Mediciones y cambios de medicación">
              <p className="text-xs text-gray-600 mb-2">Cada 💊 es un cambio de medicación (empezar, dejar o cambiar la dosis de una pastilla). Debajo, las cifras de cada etapa.</p>
              {comparaciones.map(({ tipo, tramos }) => (
                <div key={tipo} className="mb-4">
                  <p className="font-semibold mb-1">{TIPOS_MEDICION[tipo].etiqueta} ({TIPOS_MEDICION[tipo].unidad})</p>
                  <div className="break-inside-avoid">
                    <GraficoMedicion tipo={tipo} mediciones={tramos.flatMap((t) => t.mediciones)} cambios={tramos.slice(1).map((t) => t.cambio!)} alto={180} />
                  </div>
                  <div className="mt-2">
                    <TramosMedicacion tramos={tramos} tipo={tipo} hoy={hoy} propias={pestana === "yo"}
                      diario={!personal && incluir.diario ? diario : undefined} conNotas enHoja />
                  </div>
                </div>
              ))}
            </Apartado>
          )}

          {(pestana === "otros" || incluir.mediciones) && (
            <Apartado titulo={personal ? "Mediciones" : `Mediciones${personaInforme !== "Mi familiar" ? ` de ${personaInforme}` : ""}`}>
              {medicionesPeriodo.length === 0 ? <p className="text-gray-600">No hay mediciones apuntadas en este período.</p> : (
                <>
                  <ul className="space-y-0.5 mb-2">
                    {resumirMediciones(medicionesPeriodo, tiposConDatos).map((r) => (
                      <li key={r.tipo}><b>{TIPOS_MEDICION[r.tipo].corta}</b> ({TIPOS_MEDICION[r.tipo].unidad}, {r.n} {r.n === 1 ? "vez" : "veces"}): {r.texto}</li>
                    ))}
                  </ul>
                  <table className="w-full text-left border-collapse text-xs print:text-[9.5pt]">
                    <thead>
                      <tr className="text-gray-600">
                        <th className="py-1 pr-2">Día y hora</th>
                        {tiposConDatos.map((t) => <th key={t} className="py-1 pr-2">{TIPOS_MEDICION[t].corta}</th>)}
                        {conDelDia && <th className="py-1">Medicación ese día</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {filasVisibles.map(([k, f], i) => (
                        <Fragment key={k}>
                        {i > 0 && cambiosTabla.filter((c) => c.fecha > filasVisibles[i - 1][0].slice(0, 10) && c.fecha <= k.slice(0, 10)).map((c) => (
                          <tr key={`cambio-${c.fecha}`} className="border-t border-gray-300">
                            <td colSpan={tiposConDatos.length + 1 + (conDelDia ? 1 : 0)} className="py-1 font-semibold text-sky-900">💊 Desde el {fechaCorta(c.fecha)}: {textoCambio(c)}</td>
                          </tr>
                        ))}
                        <tr className="border-t border-gray-200">
                          <td className="py-1 pr-2 whitespace-nowrap">{fechaCorta(k.slice(0, 10))} {k.slice(11)}</td>
                          {tiposConDatos.map((t) => <td key={t} className="py-1 pr-2">{f[t] ?? "—"}</td>)}
                          {conDelDia && <td className="py-1">{textoDelDia(medicacionDelDia(meds, k.slice(0, 10)))}</td>}
                        </tr>
                        </Fragment>
                      ))}
                    </tbody>
                  </table>
                  {filasMediciones.length > filasVisibles.length && (
                    <p className="text-xs text-gray-600 mt-1">Solo las {MAX_FILAS_MEDICIONES} últimas de {filasMediciones.length}. El resto, en la app.</p>
                  )}
                  {fueraDeRango.length > 0 && (
                    <div className="mt-3">
                      <p className="font-semibold">Mediciones que salieron altas o bajas ({fueraDeRango.length})</p>
                      <ul className="text-xs print:text-[9.5pt] space-y-0.5 mt-1">
                        {fueraDeRango.slice(0, MAX_FUERA).map(({ m, a }) => (
                          <li key={m.id}>{fechaCorta(m.fecha)} {m.hora} · {TIPOS_MEDICION[m.tipo].corta} <b>{formatearValor(m)}</b> {TIPOS_MEDICION[m.tipo].unidad} ({a!.marca.replace(/^[↑↓] /, "")}){m.notas ? ` · ${m.notas}` : ""}</li>
                        ))}
                      </ul>
                      {fueraDeRango.length > MAX_FUERA && <p className="text-xs text-gray-600 mt-1">Solo las {MAX_FUERA} más recientes.</p>}
                      <p className="text-xs text-gray-600 mt-1">
                        Cifras usadas: {tieneRangosPropios(rangos, claveInforme) ? "las que la familia puso en la app" : "las generales de la app"}
                        {" "}(tensión {rangosInforme.tensionAltaMax}/{rangosInforme.tensionAltaMin} o más, o menos de {rangosInforme.tensionBajaMax}/{rangosInforme.tensionBajaMin}; azúcar menos de {rangosInforme.glucosaBaja} o más de {rangosInforme.glucosaAlta}, o de {rangosInforme.glucosaAltaAyunas} en ayunas; saturación menos de {rangosInforme.saturacionBaja} %, y baja desde {rangosInforme.saturacionMuyBaja} %). {AVISO_ORIENTATIVO}
                      </p>
                    </div>
                  )}
                </>
              )}
            </Apartado>
          )}

          {conMedicacion && incluir.citas && (
            <Apartado titulo="Citas">
              {citasPeriodo.length === 0 && proximas.length === 0 ? <p className="text-gray-600">No hay citas apuntadas.</p> : (
                <ul className="space-y-1">
                  {citasPeriodo.length > 0 && <li className="font-semibold">Anteriores:</li>}
                  {citasPeriodo.map((c) => (
                    <li key={c.id}>{conDia(c.fecha)}, {c.hora}: <b>{c.titulo}</b>{c.lugar ? ` (${c.lugar})` : ""}{c.realizada ? "" : " · sin confirmar"}{c.notas ? `. ${c.notas}` : ""}</li>
                  ))}
                  {proximas.length > 0 && <li className="pt-1 font-semibold">Próximas:</li>}
                  {proximas.map((c) => (
                    <li key={c.id}>{conDia(c.fecha)}, {c.hora}: <b>{c.titulo}</b>{c.lugar ? ` (${c.lugar})` : ""}</li>
                  ))}
                </ul>
              )}
            </Apartado>
          )}

          {!personal && incluir.tareas && (
            <Apartado titulo="Tareas">
              {tareasPeriodo.length === 0 ? <p className="text-gray-600">No hay tareas en este período.</p> : (
                <p>
                  {tareasHechas} hechas{tareasDescartadas ? `, ${tareasDescartadas} que ya no hacían falta` : ""}, {sinHacer.length} sin hacer.
                  {sinHacer.length > 0 && ` Sin hacer: ${sinHacer.slice(0, MAX_TAREAS).map((t) => t.texto).join("; ")}${sinHacer.length > MAX_TAREAS ? ` y ${sinHacer.length - MAX_TAREAS} más` : ""}.`}
                </p>
              )}
            </Apartado>
          )}


          <p className="text-xs text-gray-600 mt-6">
            {personal ? "Datos apuntados con la app Cuidador Familiar." : "Datos apuntados por la familia con la app Cuidador Familiar."} Las marcas de las mediciones son orientativas, no un diagnóstico. Hecho el {fechaLarga(hoy)}.
          </p>
        </article>
      )}
    </>
  );
}
