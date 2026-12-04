import { supabase } from "@/lib/supabase";
import type { TomaInfo } from "@/types";

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const dos = (n: number) => String(n).padStart(2, "0");

/** Copia de tomasInfo con la toma añadida (quién y cuándo) o quitada. */
export function aplicarInfo(
  prev: Record<string, TomaInfo> | undefined, clave: string, tomar: boolean, por: string,
): Record<string, TomaInfo> {
  const n = { ...(prev ?? {}) };
  if (tomar) n[clave] = { por, en: new Date().toISOString() };
  else delete n[clave];
  return n;
}

/** "Rosa · 9:12", o "Rosa · 6 dic, 10:05" si se marcó otro día. Vacío si no hay datos (tomas antiguas). */
export function textoToma(info: TomaInfo | undefined, fecha: string): string {
  if (!info?.en) return "";
  const d = new Date(info.en);
  if (isNaN(d.getTime())) return "";
  const hora = `${d.getHours()}:${dos(d.getMinutes())}`;
  const diaLocal = `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  const cuando = diaLocal === fecha ? hora : `${d.getDate()} ${MESES[d.getMonth()]}, ${hora}`;
  return info.por ? `${info.por} · ${cuando}` : cuando;
}

/**
 * Guarda quién marcó la toma y cuándo, en una escritura aparte de completadas_en:
 * si falla (p. ej. columna aún no creada), marcar la toma sigue funcionando igual.
 * Relee antes de escribir porque el objeto entero se sobrescribe.
 */
export async function guardarInfoToma(
  medId: string, grupoId: string, clave: string, tomar: boolean, por: string,
): Promise<Record<string, TomaInfo> | null> {
  try {
    const { data, error } = await supabase.from("medicaciones").select("tomas_info")
      .eq("id", medId).eq("grupo_id", grupoId).single();
    if (error) return null;
    const nueva = aplicarInfo(data?.tomas_info ?? {}, clave, tomar, por);
    const { error: e2 } = await supabase.from("medicaciones").update({ tomas_info: nueva })
      .eq("id", medId).eq("grupo_id", grupoId);
    return e2 ? null : nueva;
  } catch {
    return null;
  }
}
