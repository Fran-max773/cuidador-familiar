"use client";

// Franja flotante "X borrada · Deshacer", encima de la barra de navegación
export function AvisoDeshacer({ texto, onDeshacer }: { texto: string | null; onDeshacer: () => void }) {
  if (!texto) return null;
  return (
    <div
      role="status"
      className="fixed bottom-[5.5rem] left-4 right-20 z-50 max-w-md mx-auto flex items-center gap-3 rounded-2xl bg-gray-800 text-white pl-4 pr-2 py-2 shadow-xl print:hidden"
    >
      <span className="flex-1 text-sm truncate">{texto}</span>
      <button
        onClick={onDeshacer}
        className="min-h-[44px] px-4 rounded-xl bg-white/15 hover:bg-white/25 text-sm font-semibold flex-shrink-0"
      >
        Deshacer
      </button>
    </div>
  );
}
