import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";

const COLORES = {
  sky:   "border-sky-200 text-sky-600 hover:bg-sky-50",
  amber: "border-amber-300 text-amber-700 hover:bg-amber-50",
  rose:  "border-rose-200 text-rose-600 hover:bg-rose-50",
  sage:  "border-sage-300 text-sage-700 hover:bg-sage-50",
  violet: "border-violet-300 text-violet-700 hover:bg-violet-50",
};

// etiqueta: nombre completo para el lector de pantalla («Añadir medicamento»), porque en Hoy hay 4 «Añadir» a la vista
export function BotonAnadir({ color, onClick, etiqueta }: { color: keyof typeof COLORES; onClick: () => void; etiqueta?: string }) {
  return (
    <button
      onClick={onClick}
      aria-label={etiqueta}
      className={cn(
        "flex-shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3 max-[389px]:px-2 rounded-xl border-2 bg-white shadow-sm",
        "text-sm font-bold transition-colors active:scale-95",
        COLORES[color]
      )}
    >
      {/* En móviles estrechos (<390 px) solo el «+»: si no, «Medicación» y «Mediciones» se cortaban a 384 px */}
      <Plus size={18} strokeWidth={2.75} aria-hidden /> <span className="max-[389px]:sr-only">Añadir</span>
    </button>
  );
}
