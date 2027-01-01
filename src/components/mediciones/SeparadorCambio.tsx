// Línea de cambio de medicación entre las mediciones de antes y las de después (1-ene-2027).
// En /mediciones la lista va de la más nueva a la más antigua: lo de «desde el…» son las de ARRIBA, y un rótulo
// suelto se leía como el de los días, que se refieren a lo de abajo (revisión de uso) → flechas y las dos partes.
import { formatearFechaCorta } from "@/lib/utils";
import { sumarDiasStr } from "@/lib/repeticion";
import { textoCambio, type CambioMedicacion } from "@/lib/tramosMedicacion";

export function SeparadorCambio({ cambio }: { cambio: CambioMedicacion }) {
  return (
    <div className="rounded-lg border border-dashed border-sky-400 bg-sky-50 px-3 py-1.5 text-sm text-sky-900">
      <p><span aria-hidden>💊 ↑ </span><b>Desde el {formatearFechaCorta(cambio.fecha)}</b> (las de arriba): {textoCambio(cambio)}</p>
      <p className="text-xs text-sky-800"><span aria-hidden>↓ </span>Las de abajo son de antes, hasta el {formatearFechaCorta(sumarDiasStr(cambio.fecha, -1))}.</p>
    </div>
  );
}
