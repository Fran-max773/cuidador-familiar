"use client";
// Pestañas [persona cuidada] [Yo] [Otros] y, en «Otros», a quién. Las usan Mediciones y el informe.
import { cn } from "@/lib/utils";
import { PESTANAS, etiquetasPestana, type Pestana, type Personas } from "@/lib/personasMedicion";
import { Chip } from "./Chip";

interface Props {
  personas: Personas;
  pestana: Pestana;
  onPestana: (p: Pestana) => void;
  otros: string[];
  otro: string | null;
  onOtro: (nombre: string) => void;
  /** En el informe, la frase habla del informe (lleva también pastillas y citas desde el camino B) */
  enInforme?: boolean;
}

export function PestanasPersona({ personas, pestana, onPestana, otros, otro, onOtro, enInforme }: Props) {
  const et = etiquetasPestana(personas);
  return (
    <div className="space-y-2 print:hidden">
      <div role="tablist" aria-label={enInforme ? "¿De quién es el informe?" : "¿De quién son las mediciones?"} className="grid grid-cols-3 gap-1 rounded-2xl bg-beige-100 p-1">
        {PESTANAS.map((p) => (
          <button
            key={p}
            role="tab"
            aria-selected={pestana === p}
            onClick={() => onPestana(p)}
            className={cn(
              "min-h-[52px] rounded-xl px-1 py-1.5 text-center leading-tight transition-colors",
              pestana === p ? "bg-sage-600 text-white shadow-sm" : "text-gray-700 hover:bg-white/60",
            )}
          >
            <span className={cn("block truncate text-base", pestana === p ? "font-semibold" : "font-medium")}>{et[p].titulo}</span>
            <span className={cn("block truncate text-xs", pestana === p ? "text-white/90" : "text-gray-600")}>{et[p].sub}</span>
          </button>
        ))}
      </div>
      <p className="text-base text-gray-800">
        {enInforme && pestana === "cuidada" ? <>Estás viendo el informe de <b>{personas.familiar}</b>.</>
          : enInforme && pestana === "yo" ? <>Estás viendo <b>tu</b> informe.</>
          : pestana === "cuidada" ? <>Estás viendo las mediciones de <b>{personas.familiar}</b>.</>
          : pestana === "yo" ? <>Estás viendo <b>tus</b> mediciones.</>
          : otro ? <>Estás viendo las mediciones de <b>{otro}</b>.</> : <>Mediciones de otras personas.</>}
      </p>
      {pestana === "otros" && otros.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {otros.map((n) => <Chip key={n} activo={otro === n} onClick={() => onOtro(n)}>{n}</Chip>)}
        </div>
      )}
    </div>
  );
}
