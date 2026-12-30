// Pestañas por persona en Mediciones y en el informe (30-dic-2026, pedido por Fran):
// [persona cuidada] [Yo] [Otros], para que no se mezclen las mediciones del cuidador con las del familiar.
import type { Medicion } from "@/types";

export type Pestana = "cuidada" | "yo" | "otros";
export const PESTANAS: Pestana[] = ["cuidada", "yo", "otros"];

// Claves fijas para las cifras de referencia y para agrupar «se repite»: la misma persona se apunta con
// varios nombres («Mi familiar», el del perfil, "" en las antiguas; «Yo» y el nombre en el grupo).
export const CLAVE_CUIDADA = "__cuidada__";
export const CLAVE_YO = "__yo__";

export interface Personas {
  familiar: string;    // nombre con que se ve a la persona cuidada en este móvil
  yo: string;          // nombre con que se apuntan las del cuidador de ESTE móvil
  enGrupo: boolean;
  miembros: string[];
}

// La persona cuidada: el nombre del perfil. El perfil NO se comparte en el grupo (fallo 3 de la tanda 3):
// si este móvil no tiene perfil, se toma la persona más apuntada que no sea un miembro del grupo.
export function elegirPersonas(perfilNombre: string, mediciones: Medicion[], miNombre: string | null, miembros: string[]): Personas {
  const yo = miNombre || "Yo";
  const base = { yo, enGrupo: !!miNombre, miembros };
  if (perfilNombre) return { ...base, familiar: perfilNombre };
  const cuenta = new Map<string, number>();
  for (const m of mediciones) {
    if (!m.persona || m.persona === yo || m.persona === "Yo" || miembros.includes(m.persona)) continue;
    cuenta.set(m.persona, (cuenta.get(m.persona) ?? 0) + 1);
  }
  if (cuenta.has("Mi familiar")) return { ...base, familiar: "Mi familiar" };
  const masApuntada = Array.from(cuenta.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
  return { ...base, familiar: masApuntada ?? "Mi familiar" };
}

type DatosPersona = Pick<Medicion, "persona"> & Partial<Pick<Medicion, "privada" | "registradaPor">>;

export function pestanaDe(m: DatosPersona, p: Personas): Pestana {
  const persona = m.persona;
  // "" = mediciones antiguas sin persona: eran del familiar
  if (!persona || persona === p.familiar || persona === "Mi familiar") return "cuidada";
  if (persona === p.yo || persona === "Yo") return "yo";
  // En grupo, lo que otro familiar compartió para alguien que no es miembro es casi siempre la persona cuidada
  // con otro nombre en su móvil («Mamá» frente a «Carmen»; revisión de código 30-dic). Las de otras personas
  // se guardan privadas por defecto.
  if (p.enGrupo && !m.privada && m.registradaPor && m.registradaPor !== p.yo && !p.miembros.includes(persona)) return "cuidada";
  return "otros";
}

export function claveDe(m: DatosPersona, p: Personas): string {
  const t = pestanaDe(m, p);
  return t === "cuidada" ? CLAVE_CUIDADA : t === "yo" ? CLAVE_YO : m.persona;
}

export const nombreDeClave = (clave: string, p: Personas) =>
  clave === CLAVE_CUIDADA ? p.familiar : clave === CLAVE_YO ? p.yo : clave;

export const nombresOtros = (lista: Medicion[], p: Personas) =>
  Array.from(new Set(lista.filter((m) => pestanaDe(m, p) === "otros").map((m) => m.persona)));

export function etiquetasPestana(p: Personas): Record<Pestana, { titulo: string; sub: string }> {
  return {
    cuidada: { titulo: p.familiar, sub: "a quien cuidas" },
    yo: { titulo: "Yo", sub: "tus mediciones" },
    otros: { titulo: "Otros", sub: "familia y demás" },
  };
}
