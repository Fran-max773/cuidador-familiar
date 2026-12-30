// Camino B (30-dic-2026, OK de Fran): cada pastilla y cada cita dice DE QUIÉN es.
// Caso real: cuida el cónyuge, también mayor, que se toma sus pastillas y a la vez da las del otro.
//
// Campo `para` (texto, igual que `tareas.asignada_a`: el nombre del miembro, no un id):
//   ""        → la persona cuidada (todo lo que ya existía queda así, sin migrar nada)
//   "__yo__"  → el cuidador de este móvil, sin grupo
//   "Pepe"    → en grupo, las pastillas propias de ese miembro (las ve y las puede marcar toda la familia)
import { getSesionGuardada } from "@/hooks/useGrupo";
import { CLAVE_YO } from "@/lib/personasMedicion";

export const PARA_CUIDADA = "";
export const PARA_YO = CLAVE_YO; // "__yo__", la misma clave fija que en Mediciones

/** Nombre con que se guarda «para mí»: en grupo, mi nombre; sin grupo, la clave fija. */
export function paraMio(miNombre: string | null | undefined): string {
  return miNombre || PARA_YO;
}

/** Mi nombre en el grupo, aunque los grupos estén en pausa (lo traído con «Traer mis datos» lleva mi nombre). */
export function miNombreEnEsteMovil(): string | null {
  return getSesionGuardada()?.miNombre ?? null;
}

/**
 * Clave de dueño para agrupar: PARA_CUIDADA (""), PARA_YO o el nombre de otro miembro.
 * Lo que tenga mi nombre de grupo es mío, también en local.
 */
export function duenoDe(para: string | undefined | null, miNombre: string | null): string {
  if (!para) return PARA_CUIDADA;
  if (para === PARA_YO || (miNombre && para === miNombre)) return PARA_YO;
  return para;
}

export const esDeCuidada = (para: string | undefined | null) => !para;

/** Orden de los bloques: primero la persona cuidada, luego las mías y después las de otros miembros. */
export function ordenDuenos(duenos: string[]): string[] {
  const unicos = Array.from(new Set(duenos));
  const otros = unicos.filter((d) => d !== PARA_CUIDADA && d !== PARA_YO).sort((a, b) => a.localeCompare(b, "es"));
  return [
    ...(unicos.includes(PARA_CUIDADA) ? [PARA_CUIDADA] : []),
    ...(unicos.includes(PARA_YO) ? [PARA_YO] : []),
    ...otros,
  ];
}

/** Nombre de la persona cuidada para los títulos («Pastillas de Carmen»); sin perfil, «tu familiar». */
export function nombreCuidada(perfilNombre: string): string {
  return perfilNombre.trim() || "tu familiar";
}

/** Título del bloque en Hoy. */
export function tituloBloque(dueno: string, cuidada: string): string {
  if (dueno === PARA_CUIDADA) return `Pastillas de ${cuidada}`;
  if (dueno === PARA_YO) return "Mis pastillas";
  return `Pastillas de ${dueno}`;
}

/** Nombre corto para el resumen de la tarjeta plegada y la etiqueta de cada cosa. */
export function nombreCorto(dueno: string, cuidada: string): string {
  if (dueno === PARA_CUIDADA) return cuidada === "tu familiar" ? "Familiar" : cuidada;
  if (dueno === PARA_YO) return "Tú";
  return dueno;
}

/** Etiqueta para una cita o un medicamento que no es de la persona cuidada («Tuya», «De Pepe»); "" si es suya. */
export function etiquetaDueno(para: string | undefined | null, miNombre: string | null): string {
  const d = duenoDe(para, miNombre);
  if (d === PARA_CUIDADA) return "";
  return d === PARA_YO ? "Tuya" : `De ${d}`;
}

/** « (tuya)», « (de Pepe)» detrás de un nombre; "" si es de la persona cuidada. */
export function sufijoDueno(para: string | undefined | null, miNombre: string | null): string {
  const e = etiquetaDueno(para, miNombre);
  return e ? ` (${e[0].toLowerCase()}${e.slice(1)})` : "";
}
