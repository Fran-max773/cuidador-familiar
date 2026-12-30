"use client";
// Marca con palabras («↑ algo alta») junto a una medición fuera de sus cifras de referencia.
// Siempre con texto (no solo color) para que se entienda también impresa en blanco y negro.
import type { Medicion } from "@/types";
import { evaluarMedicion, rangosDe } from "@/lib/avisosMedicion";
import { useRangosMedicion } from "@/hooks/useRangosMedicion";
import { cn } from "@/lib/utils";

// clave: la de la persona (personasMedicion.claveDe), para usar sus cifras aunque tenga varios nombres
export function MarcaAviso({ medicion, clave, className }: { medicion: Medicion; clave?: string; className?: string }) {
  const { rangos, cargado } = useRangosMedicion();
  if (!cargado) return null; // sin parpadeo con las cifras generales antes de leer las propias
  const a = evaluarMedicion(medicion, rangosDe(rangos, clave ?? medicion.persona));
  if (!a) return null;
  return (
    <span
      className={cn(
        "inline-block align-middle rounded-full border px-2 py-0.5 text-xs font-semibold whitespace-nowrap",
        a.nivel === 3 ? "bg-red-50 border-red-200 text-red-800" : "bg-amber-50 border-amber-200 text-amber-800",
        className,
      )}
    >
      {a.marca}
    </span>
  );
}
