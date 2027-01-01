"use client";
// Aviso de la misma pastilla dos veces a la vez (1-ene-2027). Caso real: cada dosis se apuntó como un medicamento
// nuevo sin quitar la anterior, y las etapas salían mezcladas. «Ya no lo toma» de Hoy pone AYER como último día
// y no deja elegir una fecha pasada, así que aquí se ofrece terminar la antigua el día antes de empezar la nueva.
import { useState } from "react";
import { formatearFechaCorta } from "@/lib/utils";
import { sumarDiasStr } from "@/lib/repeticion";
import { etiquetaMed, type Repetida } from "@/lib/tramosMedicacion";

interface Props {
  repetidas: Repetida[];
  propias?: boolean;
  onTerminar: (id: string, fechaFin: string) => Promise<boolean>;
}

export function AvisoRepetidas({ repetidas, propias, onTerminar }: Props) {
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  if (!repetidas.length) return null;
  return (
    <div className="space-y-3 mb-3">
      {repetidas.map(({ antigua, nueva }) => {
        const clave = `${antigua.id}|${nueva.id}`;
        const fin = sumarDiasStr(nueva.fechaInicio, -1);
        const tomasDespues = (antigua.completadasEn ?? []).filter((k) => k.slice(0, 10) > fin).length;
        return (
          <div key={clave} className="text-sm text-amber-900 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2.5" role="status">
            <p>
              {propias ? "Tienes" : "Hay"} apuntado <b>{antigua.nombre.trim()}</b> dos veces a la vez: <b>{etiquetaMed(antigua)}</b> (desde el {formatearFechaCorta(antigua.fechaInicio)})
              {" "}y <b>{etiquetaMed(nueva)}</b> (desde el {formatearFechaCorta(nueva.fechaInicio)}).
              {" "}Si fue un cambio de dosis, termina la de antes el día anterior y las etapas saldrán bien separadas.
            </p>
            {confirmando !== clave ? (
              <button type="button" onClick={() => { setError(""); setConfirmando(clave); }}
                className="mt-2 min-h-[44px] px-4 rounded-xl bg-white border border-amber-400 font-semibold text-amber-900 hover:bg-amber-100">
                Terminar {etiquetaMed(antigua)} el {formatearFechaCorta(fin)}
              </button>
            ) : (
              <div className="mt-2 space-y-2">
                <p>
                  ¿El {formatearFechaCorta(fin)} fue el último día de {etiquetaMed(antigua)}? No se borra nada: las mediciones y las tomas se quedan guardadas.
                  {tomasDespues > 0 && ` Tiene ${tomasDespues} ${tomasDespues === 1 ? "toma marcada" : "tomas marcadas"} después de ese día, que dejarán de contar en esa pauta.`}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setConfirmando(null)} disabled={guardando}
                    className="min-h-[44px] px-4 rounded-xl bg-white border border-beige-200 text-gray-700">No</button>
                  <button type="button" disabled={guardando}
                    onClick={async () => {
                      setGuardando(true);
                      const ok = await onTerminar(antigua.id, fin);
                      setGuardando(false);
                      if (ok) setConfirmando(null);
                      else setError("No se ha podido guardar. Comprueba la conexión e inténtalo de nuevo.");
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-amber-600 text-white font-semibold disabled:opacity-60">
                    Sí, terminarla el {formatearFechaCorta(fin)}
                  </button>
                </div>
                {error && <p className="text-red-700">{error}</p>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
