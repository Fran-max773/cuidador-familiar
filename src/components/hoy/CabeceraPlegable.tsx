"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

// Página Hoy sin scroll (tanda 3, 28-dic-2026): cada sección es una tarjeta plegada con una línea de resumen.
// Toda la cabecera es un botón grande; el botón «Añadir» va aparte para poder añadir sin desplegar.

export type TonoResumen = "normal" | "hecho" | "aviso";

export interface PropsPlegable {
  abierta: boolean;
  onAlternar: () => void;
  /** Avisa a la página de que hay algo urgente (toma sin marcar, cita hoy) para abrir la tarjeta al entrar */
  onUrgente?: (urgente: boolean) => void;
}

const TONOS: Record<TonoResumen, string> = {
  normal: "text-gray-600",
  hecho:  "text-sage-700",
  aviso:  "text-red-700 font-semibold",
};

interface Props {
  emoji: string;
  titulo: string;
  resumen: ReactNode;
  tono?: TonoResumen;
  abierta: boolean;
  onAlternar: () => void;
  accion?: ReactNode;
}

// Primera línea: emoji, título corto, flecha y «Añadir». Debajo, el resumen a todo lo ancho
// (en una línea estrecha junto al botón se partía en 3 renglones en el móvil).
export function CabeceraPlegable({ emoji, titulo, resumen, tono = "normal", abierta, onAlternar, accion }: Props) {
  const idResumen = useId();
  return (
    <div className={cn(abierta && "mb-3")}>
      <div className="flex items-center gap-2">
        {/* h2 por fuera del botón: el lector de pantalla puede saltar de sección en sección */}
        <h2 className="flex-1 min-w-0 flex">
        <button
          type="button"
          onClick={onAlternar}
          aria-expanded={abierta}
          aria-describedby={!abierta ? idResumen : undefined}
          className="flex-1 min-w-0 min-h-[48px] flex items-center gap-3 max-[339px]:gap-2 text-left rounded-2xl active:scale-[0.99] transition-transform"
        >
          <span className="text-2xl w-7 text-center flex-shrink-0" aria-hidden>{emoji}</span>
          {/* En móviles de 320 px, letra un punto menor: «Medicación» y «Mediciones» se cortaban */}
          <span className="flex-1 min-w-0 truncate text-lg max-[339px]:text-base font-semibold text-gray-800 leading-tight">{titulo}</span>
          {/* «Ver» escrito con la tarjeta plegada: la flecha sola no basta para saber que se despliega.
              Abierta basta la flecha (con «Cerrar» no cabía junto a «Medicación» y «Añadir» en el móvil). */}
          <span className="flex-shrink-0 flex items-center gap-0.5 text-sm font-medium text-gray-600" aria-hidden>
            {!abierta && "Ver"}
            <ChevronDown size={22} className={cn("transition-transform", abierta && "rotate-180")} />
          </span>
        </button>
        </h2>
        {accion}
      </div>
      {/* Abierta, el detalle ya está debajo: el resumen solo se ve plegada. Tocarlo también despliega
          (para el lector de pantalla basta el botón, que lo lee como descripción). */}
      {!abierta && (
        <p
          id={idResumen}
          onClick={onAlternar}
          role="presentation"
          className={cn("pl-10 pb-1 text-[15px] leading-snug cursor-pointer", TONOS[tono])}
        >
          {resumen}
        </p>
      )}
    </div>
  );
}

/** Llama a onUrgente solo cuando cambia el valor (el callback puede cambiar en cada render sin repetir avisos). */
export function useAvisarUrgente(urgente: boolean, onUrgente?: (u: boolean) => void) {
  const ref = useRef(onUrgente);
  ref.current = onUrgente;
  useEffect(() => { ref.current?.(urgente); }, [urgente]);
}
