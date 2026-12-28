"use client";
import { useState } from "react";
import type { Incidencia } from "@/types";
import { TIPOS_INCIDENCIA } from "@/lib/incidencias";
import { BotonOpciones, BotonOpcion, PanelOpciones } from "@/components/ui/Opciones";

interface Props {
  incidencia: Incidencia;
  miNombre?: string;
  onEditar?: (i: Incidencia) => void;
  onBorrar?: (i: Incidencia) => void;
}

export function FilaIncidencia({ incidencia: i, miNombre, onEditar, onBorrar }: Props) {
  const [opciones, setOpciones] = useState(false);
  const cfg = TIPOS_INCIDENCIA[i.tipo] ?? TIPOS_INCIDENCIA.otra;
  const conOpciones = !!(onEditar || onBorrar);
  return (
    <div className="bg-white rounded-2xl border border-beige-200 px-4 py-3 print:py-1.5 print:break-inside-avoid">
      <div className="flex items-start gap-3">
        <span className="text-xl leading-none pt-0.5" aria-hidden>{cfg.emoji}</span>
        <div className="flex-1 min-w-0">
          <p className="text-gray-800">
            <span className="font-semibold">{cfg.nombre}</span>
            {i.hora && <span className="text-sm text-gray-600"> · {i.hora}</span>}
          </p>
          {i.texto && <p className="text-sm text-gray-700">{i.texto}</p>}
          {i.apuntadaPor && i.apuntadaPor !== miNombre && (
            <p className="text-xs text-gray-500">Lo apuntó {i.apuntadaPor}</p>
          )}
        </div>
        {conOpciones && (
          <div className="-mr-3 -mt-1">
            <BotonOpciones abierto={opciones} onClick={() => setOpciones((o) => !o)} etiqueta={cfg.nombre} />
          </div>
        )}
      </div>
      {opciones && (
        <PanelOpciones>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2">
            {onEditar && <BotonOpcion onClick={() => { setOpciones(false); onEditar(i); }}>✏️ Cambiar</BotonOpcion>}
            {onBorrar && <BotonOpcion peligro onClick={() => { setOpciones(false); onBorrar(i); }}>🗑️ Borrar</BotonOpcion>}
            <BotonOpcion onClick={() => setOpciones(false)}>Cerrar</BotonOpcion>
          </div>
        </PanelOpciones>
      )}
    </div>
  );
}
