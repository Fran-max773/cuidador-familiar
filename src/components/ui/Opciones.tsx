"use client";
import { MoreHorizontal } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useRef, type ReactNode } from "react";

// «⋯ Opciones» con las acciones escritas (tanda 3, 28-dic-2026): sustituye a los iconos grises
// sin texto (papelera, lápiz, triángulo…), difíciles de entender para personas mayores.
// El panel se abre DENTRO de la tarjeta, no flotando: con dedos torpes un menú flotante falla más.

export function BotonOpciones({ abierto, onClick, etiqueta }: { abierto: boolean; onClick: () => void; etiqueta?: string }) {
  return (
    <button
      onClick={onClick}
      aria-expanded={abierto}
      aria-label={etiqueta ? `Opciones: ${etiqueta}` : undefined}
      className={cn(
        "flex-shrink-0 inline-flex items-center gap-1 min-h-[44px] px-3 rounded-xl text-sm font-medium transition-colors print:hidden",
        abierto ? "bg-beige-100 text-gray-800" : "text-gray-600 hover:bg-beige-100"
      )}
    >
      <MoreHorizontal size={18} aria-hidden /> Opciones
    </button>
  );
}

export function PanelOpciones({ children, className }: { children: ReactNode; className?: string }) {
  // Al abrirse cerca del final de la pantalla quedaba tapado por la barra de abajo (revisión 28-dic):
  // se desplaza lo justo para verlo entero; scroll-mb deja sitio a la barra y al botón SOS.
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, []);
  return (
    <div ref={ref} className={cn("mt-2 rounded-xl border border-beige-200 bg-beige-50 p-3 space-y-2 scroll-mb-40 scroll-mt-20 print:hidden", className)}>
      {children}
    </div>
  );
}

export function BotonOpcion({ onClick, children, peligro, className }: {
  onClick: () => void; children: ReactNode; peligro?: boolean; className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "min-h-[44px] px-3 rounded-xl border text-sm font-medium text-left",
        peligro ? "border-red-200 bg-red-50 text-red-700" : "border-beige-200 bg-white text-gray-700",
        className
      )}
    >
      {children}
    </button>
  );
}
