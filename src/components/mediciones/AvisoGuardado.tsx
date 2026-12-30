"use client";
// Lo que se ve en la ventana de «Añadir medición» tras guardar una toma de HOY que sale fuera de sus cifras.
// Tono tranquilo: sin mayúsculas ni signos de exclamación; el nivel 3 lleva al SOS.
import Link from "next/link";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/Button";
import { AVISO_ORIENTATIVO, type Aviso } from "@/lib/avisosMedicion";
import { cn } from "@/lib/utils";

export function AvisoGuardado({ aviso, onRepetir, onEntendido }: { aviso: Aviso; onRepetir: () => void; onEntendido: () => void }) {
  const fuerte = aviso.nivel === 3;
  // La ventana venía desplazada hasta el botón «Guardar»: volver arriba para que se lea primero el aviso
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const caja = ref.current?.parentElement; if (caja) caja.scrollTop = 0; }, [aviso]);
  return (
    <div ref={ref} className="space-y-4">
      <div
        role="status"
        className={cn("rounded-2xl border p-4 space-y-2", fuerte ? "bg-red-50 border-red-200" : "bg-amber-50 border-amber-200")}
      >
        <p className={cn("text-[17px] font-semibold", fuerte ? "text-red-900" : "text-amber-900")}>{aviso.titulo}</p>
        {aviso.texto.map((t) => <p key={t} className="text-base text-gray-800 leading-relaxed">{t}</p>)}
        <p className="text-sm text-gray-700 pt-1">{AVISO_ORIENTATIVO}</p>
      </div>
      <div className="flex flex-col gap-2">
        {aviso.sos && (
          <Link
            href="/emergencias"
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold px-5"
          >
            📞 Teléfonos de urgencia (112)
          </Link>
        )}
        {aviso.repetir && <Button variante="secundario" className="w-full" onClick={onRepetir}>Repetir la toma</Button>}
        <Button className="w-full" onClick={onEntendido}>Entendido</Button>
      </div>
    </div>
  );
}
