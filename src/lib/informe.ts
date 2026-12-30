// Cálculos del informe para la cita (tanda 3, 28-dic-2026). Solo lee datos: no guarda nada.
// La app no interpreta los valores: da medias, mínimos y máximos, sin decir si son buenos o malos.
import type { Medicacion, Medicion, TipoMedicion } from "@/types";
import { sumarDiasStr } from "@/lib/repeticion";

export interface ResumenTomas {
  med: Medicacion;
  esperadas: number;
  marcadas: number;
  activa: boolean;     // se sigue dando hoy
  desdeEn: string;     // primer día dentro del período
  hastaEn: string;     // último día dentro del período
}

// Tomas marcadas frente a las que tocaban en el período, HASTA AYER: las de hoy pueden estar
// aún sin marcar porque se acaban de dar (revisión en frío 28-dic: restaban a las 9:02 la de las 9:00)
export function resumirTomas(meds: Medicacion[], desde: string, hoy: string): ResumenTomas[] {
  const out: ResumenTomas[] = [];
  const ayer = sumarDiasStr(hoy, -1);
  for (const med of meds) {
    const fin = med.fechaFin || "9999-12-31";
    const ini = med.fechaInicio > desde ? med.fechaInicio : desde;
    const hasta = fin < ayer ? fin : ayer;
    const activa = med.fechaInicio <= hoy && fin >= hoy;
    if (!med.horas?.length) continue;
    // Uno que empieza hoy no tiene tomas hasta ayer, pero el médico debe verlo en la lista
    if (ini > hasta) { if (activa) out.push({ med, esperadas: 0, marcadas: 0, activa, desdeEn: med.fechaInicio, hastaEn: hoy }); continue; }
    let esperadas = 0;
    let marcadas = 0;
    const hechas = new Set(med.completadasEn ?? []);
    for (let d = ini; d <= hasta; d = sumarDiasStr(d, 1)) {
      for (const h of med.horas) {
        esperadas++;
        if (hechas.has(`${d}_${h}`)) marcadas++;
      }
    }
    out.push({ med, esperadas, marcadas, activa, desdeEn: ini, hastaEn: hasta });
  }
  // Primero lo que se da ahora; después las pautas que ya terminaron
  return out.sort((a, b) => Number(b.activa) - Number(a.activa) || a.med.nombre.localeCompare(b.med.nombre));
}

// Sin porcentaje en la hoja (revisión de uso 28-dic): «1 de 25 (4 %)» se leía como «no se lo dan»,
// cuando lo normal es que se dieran sin marcar. Solo se avisa si se marcó menos de la mitad.
export const pocasMarcadas = (r: ResumenTomas) => r.esperadas > 0 && r.marcadas * 2 < r.esperadas;

const fmt = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });

export interface ResumenMedicion { tipo: TipoMedicion; n: number; texto: string }

// «media 132/81. La máxima, de 118 a 145; la mínima, de 70 a 90» (revisión de uso 30-dic: «alta… baja…» se leía como tensión alta y baja a la vez).
// Con menos de 3 medidas no se resume: basta la tabla («entre 72 y 72» parecía un error).
export function resumirMediciones(lista: Medicion[], orden: TipoMedicion[]): ResumenMedicion[] {
  const out: ResumenMedicion[] = [];
  for (const tipo of orden) {
    const de = lista.filter((m) => m.tipo === tipo);
    if (de.length < 3) continue;
    const v = de.map((m) => Number(m.valor));
    const media = v.reduce((s, x) => s + x, 0) / v.length;
    if (tipo === "tension") {
      const v2 = de.map((m) => Number(m.valor2 ?? 0)).filter((x) => x > 0);
      const media2 = v2.length ? v2.reduce((s, x) => s + x, 0) / v2.length : 0;
      out.push({ tipo, n: de.length, texto:
        `media ${Math.round(media)}${v2.length ? `/${Math.round(media2)}` : ""}. La máxima, de ${fmt(Math.min(...v))} a ${fmt(Math.max(...v))}` +
        (v2.length ? `; la mínima, de ${fmt(Math.min(...v2))} a ${fmt(Math.max(...v2))}` : "") });
    } else {
      out.push({ tipo, n: de.length, texto: `media ${fmt(media)} · de ${fmt(Math.min(...v))} a ${fmt(Math.max(...v))}` });
    }
  }
  return out;
}
