"use client";
import type { Incidencia } from "@/types";
import { aFecha } from "@/lib/repeticion";
import { etiquetaDiaIncidencia } from "@/lib/incidencias";
import { FilaIncidencia } from "@/components/diario/FilaIncidencia";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function cabeceraDia(fecha: string) {
  const d = aFecha(fecha);
  const larga = `${DIAS[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()]}`;
  const corta = etiquetaDiaIncidencia(fecha);
  return corta === "hoy" || corta === "ayer" ? `${corta[0].toUpperCase()}${corta.slice(1)} · ${larga}` : larga;
}

// Lista del diario agrupada por día (la más reciente arriba). La usan Hoy y el Historial.
export function ListaDiario({ incidencias, miNombre, onEditar, onBorrar }: {
  incidencias: Incidencia[]; miNombre?: string;
  onEditar?: (i: Incidencia) => void; onBorrar?: (i: Incidencia) => void;
}) {
  const dias: { fecha: string; items: Incidencia[] }[] = [];
  for (const i of incidencias) {
    const ultimo = dias[dias.length - 1];
    if (ultimo && ultimo.fecha === i.fecha) ultimo.items.push(i);
    else dias.push({ fecha: i.fecha, items: [i] });
  }
  return (
    <div className="space-y-3">
      {dias.map((d) => (
        <div key={d.fecha} className="print:break-inside-avoid">
          <p className="text-sm font-semibold text-gray-700 mb-1.5 first-letter:uppercase">{cabeceraDia(d.fecha)}</p>
          <div className="space-y-2">
            {d.items.map((i) => (
              <FilaIncidencia key={i.id} incidencia={i} miNombre={miNombre} onEditar={onEditar} onBorrar={onBorrar} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
