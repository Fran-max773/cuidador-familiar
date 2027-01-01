// Mediciones y cambios de medicación (1-ene-2027, pedido por Fran): para ver si las lecturas (tensión, azúcar…)
// cambian al empezar, dejar o cambiar la dosis de una pastilla. Solo lee datos: no guarda nada.
// La app NO interpreta: da las cifras de cada etapa y el médico decide si la medicación ha influido.
import type { Incidencia, Medicacion, Medicion, TipoMedicion } from "@/types";
import { sumarDiasStr } from "@/lib/repeticion";
import { resumirMediciones } from "@/lib/informe";

export interface CambioMedicacion {
  fecha: string;           // primer día con la medicación nueva
  empiezan: Medicacion[];
  terminan: Medicacion[];  // su último día fue el anterior a `fecha`
}

export interface Tramo {
  desde: string;
  hasta: string;
  activas: Medicacion[];   // las que se tomaban en toda la etapa
  cambio: CambioMedicacion | null; // el cambio con que empieza (null en la primera)
  numero: number | null;   // número de su marca 💊 en el gráfico (el mismo orden que los cambios)
  mediciones: Medicion[];
}

const normal = (t: string | undefined) => (t ?? "").trim().toLowerCase();
const normDosis = (t: string | undefined) => (t ?? "").toLowerCase().replace(/\s+/g, "");

export const etiquetaMed = (m: Medicacion) => `${(m.nombre ?? "").trim()}${(m.dosis ?? "").trim() ? ` ${m.dosis.trim()}` : ""}`;

/**
 * Último día a efectos de etapas. Si se quitó la pastilla el MISMO día en que empezó la misma con otra dosis
 * («Ya no lo toma» con una toma ya marcada ese día pone fin = hoy), ese día cuenta ya para la nueva: si no, salían
 * dos cambios y una etapa de un día con las dos dosis (revisión de código 1-ene-2027). Solo es cálculo: no toca datos.
 */
function finEfectivo(m: Medicacion, meds: Medicacion[]): string {
  const fin = m.fechaFin || "9999-12-31";
  const sigue = meds.some((o) => o.id !== m.id && normal(o.nombre) === normal(m.nombre) && (o.para ?? "") === (m.para ?? "")
    && o.fechaInicio === fin && m.fechaInicio < fin);
  return sigue ? sumarDiasStr(fin, -1) : fin;
}

/** Cambios con fecha dentro de (desde, hasta]: un cambio el mismo día `desde` ya forma parte de la primera etapa. */
export function cambiosMedicacion(meds: Medicacion[], desde: string, hasta: string): CambioMedicacion[] {
  const mapa = new Map<string, CambioMedicacion>();
  const de = (f: string) => { const c = mapa.get(f) ?? { fecha: f, empiezan: [], terminan: [] }; mapa.set(f, c); return c; };
  for (const m of meds) {
    if (m.fechaInicio > desde && m.fechaInicio <= hasta) de(m.fechaInicio).empiezan.push(m);
    const fin = finEfectivo(m, meds);
    if (fin < "9999-12-31") {
      const siguiente = sumarDiasStr(fin, 1);
      if (siguiente > desde && siguiente <= hasta && m.fechaInicio <= fin) de(siguiente).terminan.push(m);
    }
  }
  return Array.from(mapa.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

/** Texto corto de un cambio: «Enalapril pasa de 10 mg a 20 mg» si es la misma pastilla con otra dosis. */
export function textoCambio(c: CambioMedicacion): string {
  const partes: string[] = [];
  const terminan = [...c.terminan];
  for (const e of c.empiezan) {
    const i = terminan.findIndex((t) => normal(t.nombre) === normal(e.nombre));
    if (i >= 0) {
      const t = terminan.splice(i, 1)[0];
      if (normDosis(t.dosis) !== normDosis(e.dosis)) partes.push(`${e.nombre.trim()} pasa de ${t.dosis.trim() || "sin dosis"} a ${e.dosis.trim() || "sin dosis"}`);
      else if ([...(t.horas ?? [])].sort().join() !== [...(e.horas ?? [])].sort().join()) partes.push(`${e.nombre.trim()} cambia de horario (${(e.horas ?? []).join(", ")})`);
      else partes.push(`${e.nombre.trim()} se vuelve a apuntar`);
    } else partes.push(`se añade ${etiquetaMed(e)}`);
  }
  for (const t of terminan) partes.push(`se deja ${etiquetaMed(t)}`);
  const texto = partes.join("; ");
  return texto[0].toUpperCase() + texto.slice(1);
}

/** Etapas entre cambios, cada una con sus mediciones (ya filtradas por persona y tipo). */
export function calcularTramos(meds: Medicacion[], mediciones: Medicion[], desde: string, hasta: string): Tramo[] {
  const cambios = cambiosMedicacion(meds, desde, hasta);
  const inicios = [desde, ...cambios.map((c) => c.fecha)];
  return inicios.map((ini, i) => {
    const fin = i + 1 < inicios.length ? sumarDiasStr(inicios[i + 1], -1) : hasta;
    return {
      desde: ini,
      hasta: fin,
      activas: meds.filter((m) => m.fechaInicio <= ini && finEfectivo(m, meds) >= ini)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
      cambio: i === 0 ? null : cambios[i - 1],
      numero: i === 0 ? null : i,
      mediciones: mediciones.filter((m) => m.fecha >= ini && m.fecha <= fin),
    };
  });
}

/** Solo merece la pena enseñar las etapas si hay mediciones en al menos dos de ellas. */
export const hayComparacion = (tramos: Tramo[]) => tramos.filter((t) => t.mediciones.length > 0).length >= 2;

export interface Repetida { antigua: Medicacion; nueva: Medicacion }

/**
 * La misma pastilla dos veces a la vez (p. ej. se añadió la de 20 mg sin quitar la de 10 mg): cada pareja,
 * con la que empezó antes como «antigua». Se arregla terminando la antigua el día antes de empezar la nueva.
 */
export function pastillasRepetidas(tramos: Tramo[]): Repetida[] {
  const out = new Map<string, Repetida>();
  for (const t of tramos) {
    const activas = [...t.activas].sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio));
    for (let i = 0; i < activas.length; i++) for (let j = i + 1; j < activas.length; j++) {
      const [a, b] = [activas[i], activas[j]];
      // Empiezan el mismo día: no se sabe cuál sustituye a cuál (y puede que se tomen las dos a la vez)
      if (normal(a.nombre) !== normal(b.nombre) || a.fechaInicio === b.fechaInicio) continue;
      out.set(`${a.id}|${b.id}`, { antigua: a, nueva: b });
    }
  }
  return Array.from(out.values());
}

/** Tomas marcadas frente a las que tocaban en la etapa, hasta ayer (las de hoy pueden estar aún sin marcar). */
export function tomasEnTramo(m: Medicacion, t: Tramo, hoy: string): { marcadas: number; esperadas: number } {
  const ayer = sumarDiasStr(hoy, -1);
  const ini = m.fechaInicio > t.desde ? m.fechaInicio : t.desde;
  const finMed = m.fechaFin || "9999-12-31";
  let fin = t.hasta < finMed ? t.hasta : finMed;
  if (fin > ayer) fin = ayer;
  let esperadas = 0, marcadas = 0;
  const hechas = new Set(m.completadasEn ?? []);
  for (let d = ini; d <= fin; d = sumarDiasStr(d, 1)) {
    for (const h of m.horas ?? []) { esperadas++; if (hechas.has(`${d}_${h}`)) marcadas++; }
  }
  return { marcadas, esperadas };
}

/** «media 132/81. La máxima, de 118 a 145…» (misma frase que el informe); null con menos de 3 medidas. */
export const cifrasTramo = (t: Tramo, tipo: TipoMedicion) => resumirMediciones(t.mediciones, [tipo])[0] ?? null;

export const diarioEnTramo = (diario: Incidencia[], t: Tramo) => diario.filter((i) => i.fecha >= t.desde && i.fecha <= t.hasta);

/** Cambios entre dos mediciones seguidas (en listas de la más nueva a la más antigua): antigua < fecha <= nueva. */
export const cambiosEntre = (cambios: CambioMedicacion[], masNueva: string, masAntigua: string) =>
  cambios.filter((c) => c.fecha > masAntigua && c.fecha <= masNueva).sort((a, b) => b.fecha.localeCompare(a.fecha));

/** Primera fecha que se ve en el gráfico (solo enseña las 30 últimas): las etapas empiezan ahí para que sus 💊 coincidan. */
export function inicioGrafico(lista: Medicion[], hoy: string): string {
  const orden = [...lista].sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`)).slice(-MAX_PUNTOS_GRAFICO);
  return orden[0]?.fecha ?? hoy;
}

export const MAX_PUNTOS_GRAFICO = 30;

/** Nombres que figuran dos veces en la etapa (p. ej. 10 mg y 20 mg abiertas a la vez). */
export const repetidasEnTramo = (t: Tramo) => {
  const vistos = new Map<string, number>();
  for (const m of t.activas) vistos.set(normal(m.nombre), (vistos.get(normal(m.nombre)) ?? 0) + 1);
  return t.activas.filter((m, i, l) => (vistos.get(normal(m.nombre)) ?? 0) > 1 && l.findIndex((o) => normal(o.nombre) === normal(m.nombre)) === i).map((m) => m.nombre.trim());
};

// ── Medicación de cada día, al lado de cada medición (1-ene-2027, pedido por Fran: «ver qué tomé esos días») ──
export interface TomaDelDia { m: Medicacion; marcadas: number; esperadas: number }

export function medicacionDelDia(meds: Medicacion[], fecha: string): TomaDelDia[] {
  return meds
    .filter((m) => m.fechaInicio <= fecha && finEfectivo(m, meds) >= fecha)
    .sort((a, b) => (a.nombre ?? "").localeCompare(b.nombre ?? "", "es"))
    .map((m) => {
      const hechas = new Set(m.completadasEn ?? []);
      const horas = m.horas ?? [];
      return { m, esperadas: horas.length, marcadas: horas.filter((h) => hechas.has(`${fecha}_${h}`)).length };
    });
}

/** «Enalapril 20 mg ✓ · Amlodipino 5 mg (sin marcar)»; «—» si ese día no tocaba nada. */
export function textoDelDia(lista: TomaDelDia[]): string {
  if (!lista.length) return "—";
  return lista.map((x) => `${etiquetaMed(x.m)}${x.esperadas === 0 ? ""
    : x.marcadas === x.esperadas ? " ✓"
    : x.marcadas === 0 ? " (sin marcar)"
    : ` (${x.marcadas} de ${x.esperadas})`}`).join(" · ");
}

/** «del 22 nov al 11 dic» si ya terminó; «desde el 12 dic» si sigue. Con el año si no es el de hoy. */
export function periodoMed(m: Medicacion, hoy: string): string {
  const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const sinAno = (d: string) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1]}`;
  const f = (d: string) => `${sinAno(d)}${d.slice(0, 4) !== hoy.slice(0, 4) ? ` de ${d.slice(0, 4)}` : ""}`;
  const fin = m.fechaFin || "9999-12-31";
  // El año una sola vez si las dos fechas son del mismo: «del 2 dic al 16 dic de 2026»
  if (fin < hoy) return `del ${m.fechaInicio.slice(0, 4) === fin.slice(0, 4) ? sinAno(m.fechaInicio) : f(m.fechaInicio)} al ${f(fin)}`;
  if (m.fechaInicio > hoy) return `desde el ${f(m.fechaInicio)} (aún no ha empezado)`;
  return `desde el ${f(m.fechaInicio)}`;
}
