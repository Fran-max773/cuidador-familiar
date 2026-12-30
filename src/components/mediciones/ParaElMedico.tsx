"use client";
// Nivel 2 de los avisos: si algo se repite, sugerir enseñárselo al médico, sin alarmar.
import Link from "next/link";
import type { Medicion } from "@/types";
import { buscarRepetidas, textoRepeticion, evaluarMedicion, rangosDe, DIAS_REPETIDAS } from "@/lib/avisosMedicion";
import { sumarDiasStr } from "@/lib/repeticion";
import { useRangosMedicion } from "@/hooks/useRangosMedicion";
import { fechaLocal } from "@/lib/utils";
import { claveDe, nombreDeClave, type Pestana, type Personas } from "@/lib/personasMedicion";

export function ParaElMedico({ mediciones, personas, pestana = "cuidada", persona = null }: { mediciones: Medicion[]; personas: Personas; pestana?: Pestana; persona?: string | null }) {
  const { rangos, cargado } = useRangosMedicion();
  if (!cargado) return null;
  const hoy = fechaLocal();
  const clave = (m: Medicion) => claveDe(m, personas);
  const repetidas = buscarRepetidas(mediciones, rangos, hoy, clave, (c) => nombreDeClave(c, personas));
  if (!repetidas.length) return null;
  const desde = sumarDiasStr(hoy, -(DIAS_REPETIDAS - 1));
  const hayFuerte = mediciones.some((m) => m.fecha >= desde && m.fecha <= hoy && evaluarMedicion(m, rangosDe(rangos, clave(m)))?.nivel === 3);
  // El informe se abre en la misma pestaña (la persona cuidada, tú u otra persona)
  const q = new URLSearchParams();
  if (pestana !== "cuidada") q.set("pestana", pestana);
  if (persona) q.set("persona", persona);
  const href = q.toString() ? `/informe?${q}` : "/informe";
  const suMedico = pestana === "yo" ? "tu médico o enfermera" : "su médico o enfermera";
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-2 no-print">
      <p className="text-[17px] font-semibold text-amber-900">📋 Para enseñar a {pestana === "yo" ? "tu" : "su"} médico</p>
      <ul className="space-y-1">
        {repetidas.map((r) => (
          <li key={`${r.clave}|${r.tipo}|${r.sentido}`} className="text-base text-gray-800 leading-relaxed">{textoRepeticion(r, pestana === "yo")}</li>
        ))}
      </ul>
      <p className="text-base text-gray-800">
        {hayFuerte
          ? `Entre ellas hay alguna muy alta o muy baja. Si no lo has hecho ya, llama a ${pestana === "yo" ? "tu" : "su"} centro de salud y cuéntaselo.`
          : `No es motivo de alarma, pero conviene que lo vea ${suMedico} en la próxima visita.`}
      </p>
      <Link href={href} className="inline-flex items-center min-h-[44px] font-semibold text-amber-900 underline underline-offset-2">
        Ver el informe para el médico →
      </Link>
    </div>
  );
}
