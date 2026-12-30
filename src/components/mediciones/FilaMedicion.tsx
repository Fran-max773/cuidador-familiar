"use client";
import { useState } from "react";
import type { Medicion } from "@/types";
import { TIPOS_MEDICION, formatearValor } from "@/lib/mediciones";
import { formatearFechaCorta } from "@/lib/utils";
import { BotonOpciones, BotonOpcion, PanelOpciones } from "@/components/ui/Opciones";
import { MarcaAviso } from "./MarcaAviso";

interface Props {
  medicion: Medicion;
  mostrarFecha?: boolean;
  onEliminar?: (id: string) => void;
  onEditar?: (m: Medicion) => void;
  clave?: string; // clave de la persona para las cifras de los avisos
}

export function FilaMedicion({ medicion: m, mostrarFecha = true, onEliminar, onEditar, clave }: Props) {
  const cfg = TIPOS_MEDICION[m.tipo];
  const [opciones, setOpciones] = useState(false);
  const conOpciones = !!(onEditar || onEliminar);
  return (
    <div className="bg-white rounded-2xl border border-beige-200 px-4 py-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-rose-50 flex items-center justify-center text-xl flex-shrink-0" aria-hidden>
          {cfg.emoji}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-gray-800">
            <span className="text-lg font-semibold">{formatearValor(m)}</span>{" "}
            <span className="text-sm text-gray-500">{cfg.unidad}</span>
            <span className="text-sm text-gray-500"> · {cfg.corta}</span>
            <MarcaAviso medicion={m} clave={clave} className="ml-2" />
          </p>
          <p className="text-sm text-gray-500 truncate">
            {m.persona}
            {" · "}
            {mostrarFecha ? `${formatearFechaCorta(m.fecha)}, ` : ""}{m.hora}
            {m.privada && (
              <span className="ml-1.5 text-xs text-gray-400" title="Guardada solo en este dispositivo">🔒 Solo tú</span>
            )}
          </p>
          {(m.notas || m.registradaPor) && (
            <p className="text-xs text-gray-400 truncate">
              {m.notas}
              {m.notas && m.registradaPor ? " · " : ""}
              {m.registradaPor ? `Apuntado por ${m.registradaPor}` : ""}
            </p>
          )}
        </div>
        {/* «⋯ Opciones» con las acciones escritas (antes, lápiz y papelera sin texto) */}
        {conOpciones && (
          <div className="-mr-3">
            <BotonOpciones abierto={opciones} onClick={() => setOpciones((o) => !o)} etiqueta={`${cfg.corta} ${formatearValor(m)}`} />
          </div>
        )}
      </div>
      {opciones && (
        <PanelOpciones>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-3 gap-2">
            {onEditar && <BotonOpcion onClick={() => { setOpciones(false); onEditar(m); }}>✏️ Corregir</BotonOpcion>}
            {onEliminar && <BotonOpcion peligro onClick={() => { setOpciones(false); onEliminar(m.id); }}>🗑️ Borrar</BotonOpcion>}
            <BotonOpcion onClick={() => setOpciones(false)}>Cerrar</BotonOpcion>
          </div>
        </PanelOpciones>
      )}
    </div>
  );
}
