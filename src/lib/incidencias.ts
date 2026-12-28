// Diario de incidencias: tipos con su emoji y nombre. La app no interpreta nada (ni consejos ni alarmas).
import type { Incidencia, TipoIncidencia } from "@/types";
import { fechaLocal, formatearFechaCorta } from "@/lib/utils";

// una / plural: para el recuento («1 noche mala», «3 veces sin comer»)
export const TIPOS_INCIDENCIA: Record<TipoIncidencia, { emoji: string; nombre: string; una: string; plural: string }> = {
  caida:     { emoji: "🤕", nombre: "Caída",               una: "caída",                       plural: "caídas" },
  noche:     { emoji: "🌙", nombre: "Noche mala",          una: "noche mala",                  plural: "noches malas" },
  comida:    { emoji: "🍽️", nombre: "No ha comido",        una: "vez sin comer",               plural: "veces sin comer" },
  confusion: { emoji: "😟", nombre: "Confusión o nervios", una: "vez con confusión o nervios", plural: "veces con confusión o nervios" },
  fiebre:    { emoji: "🤒", nombre: "Fiebre o malestar",   una: "vez con fiebre o malestar",   plural: "veces con fiebre o malestar" },
  orina:     { emoji: "🚽", nombre: "Escapes de orina",    una: "escape de orina",             plural: "escapes de orina" },
  otra:      { emoji: "✏️", nombre: "Otra cosa",           una: "cosa más",                    plural: "cosas más" },
};
export const ORDEN_TIPOS: TipoIncidencia[] = ["caida", "noche", "comida", "confusion", "fiebre", "orina", "otra"];

// Lo que se enseña de una incidencia: el texto si lo hay; si no, el nombre del tipo
export function tituloIncidencia(i: Incidencia) {
  return i.texto?.trim() || TIPOS_INCIDENCIA[i.tipo]?.nombre || "Incidencia";
}

export function ordenarIncidencias(lista: Incidencia[]) {
  return [...lista].sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`));
}

export function etiquetaDiaIncidencia(iso: string): string {
  const d = new Date();
  if (iso === fechaLocal(d)) return "hoy";
  d.setDate(d.getDate() - 1);
  if (iso === fechaLocal(d)) return "ayer";
  return formatearFechaCorta(iso);
}

// «2 noches malas, 1 caída» (ordenado de más a menos)
export function recuentoIncidencias(lista: Incidencia[]) {
  const n = new Map<TipoIncidencia, number>();
  for (const i of lista) n.set(i.tipo, (n.get(i.tipo) ?? 0) + 1);
  return Array.from(n.entries()).sort((a, b) => b[1] - a[1])
    .map(([t, c]) => `${c} ${c === 1 ? TIPOS_INCIDENCIA[t].una : TIPOS_INCIDENCIA[t].plural}`)
    .join(", ");
}
