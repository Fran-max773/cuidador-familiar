"use client";
// «¿Alguna de estas pastillas es tuya?» (1-ene-2027, caso de Fran): sus tensiones estaban en «Yo», pero sus pastillas,
// apuntadas antes de poder decir de quién son, quedaron como de la persona cuidada. Así no se cruzaban en el informe.
// Sale en la pestaña «Yo» de /mediciones y del informe cuando no hay ninguna pastilla «Para mí».
import { useState } from "react";
import { etiquetaMed, periodoMed } from "@/lib/tramosMedicacion";
import type { Medicacion } from "@/types";

interface Props {
  meds: Medicacion[];      // las de la persona cuidada
  cuidada: string;         // su nombre («Carmen» o «tu familiar»)
  hoy: string;
  onPasar: (ids: string[]) => Promise<boolean>;
}

export function AvisoPasarAMias({ meds, cuidada, hoy, onPasar }: Props) {
  const [elegidas, setElegidas] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  if (!meds.length) return null;
  const lista = [...meds].sort((a, b) => a.fechaInicio.localeCompare(b.fechaInicio) || (a.nombre ?? "").localeCompare(b.nombre ?? "", "es"));
  const alternar = (id: string) => setElegidas((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  return (
    <div className="rounded-xl border border-sky-300 bg-sky-50 px-4 py-3 text-sky-950 print:hidden" role="region" aria-label="Pasar pastillas a Yo">
      <p className="font-semibold">¿Alguna de estas pastillas es tuya?</p>
      <p className="text-sm mt-1">
        Tus mediciones están en «Yo», pero todas las pastillas están apuntadas como de {cuidada}. Marca las tuyas y pásalas
        a «Yo»: así saldrán junto a tus mediciones y en tu informe. No se borra nada: las tomas y las fechas se quedan igual.
      </p>
      <ul className="mt-2 space-y-1">
        {lista.map((m) => (
          <li key={m.id}>
            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer">
              <input type="checkbox" checked={elegidas.includes(m.id)} onChange={() => alternar(m.id)} className="w-5 h-5 accent-sky-700 flex-shrink-0" />
              <span><b>{etiquetaMed(m)}</b> <span className="text-sm text-gray-700">· {periodoMed(m, hoy)}</span></span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" disabled={guardando}
        onClick={async () => {
          if (!elegidas.length) { setError("Marca primero las pastillas que son tuyas."); return; }
          setError(""); setGuardando(true);
          const ok = await onPasar(elegidas);
          setGuardando(false);
          if (ok) setElegidas([]);
          else setError("No se ha podido guardar. Comprueba la conexión e inténtalo de nuevo.");
        }}
        className="mt-2 w-full min-h-[48px] rounded-xl bg-sky-700 text-white font-semibold disabled:opacity-60">
        {elegidas.length ? `Pasar a mis pastillas (${elegidas.length})` : "Pasar a mis pastillas"}
      </button>
      {error && <p className="text-sm text-red-700 mt-2" role="alert">{error}</p>}
    </div>
  );
}
