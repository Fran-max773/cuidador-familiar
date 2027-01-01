"use client";
// Cifras de cada etapa de la medicación (1-ene-2027): media, mínima y máxima entre un cambio y el siguiente.
// Sin interpretar: no dice si ha mejorado o empeorado. Lo usan /mediciones y el informe para el médico.
import type { Incidencia, TipoMedicion } from "@/types";
import { TIPOS_MEDICION } from "@/lib/mediciones";
import { recuentoIncidencias } from "@/lib/incidencias";
import { formatearFechaCorta, cn } from "@/lib/utils";
import { cifrasTramo, diarioEnTramo, etiquetaMed, repetidasEnTramo, textoCambio, tomasEnTramo, type Tramo } from "@/lib/tramosMedicacion";

interface Props {
  tramos: Tramo[];
  tipo: TipoMedicion;
  hoy: string;
  propias?: boolean;        // pastillas del propio cuidador: «tomadas» en vez de «dadas»
  diario?: Incidencia[];    // solo en el informe de la persona cuidada
  conNotas?: boolean;       // notas de cada medición (en el informe)
  enHoja?: boolean;         // estilo de la hoja impresa
}

export function TramosMedicacion({ tramos, tipo, hoy, propias, diario, conNotas, enHoja }: Props) {
  const cfg = TIPOS_MEDICION[tipo];
  const conDatos = tramos.filter((t) => t.mediciones.length > 0);
  return (
    <div className={cn("space-y-2", enHoja && "space-y-1.5")}>
      {conDatos.map((t, n) => {
        const cifras = cifrasTramo(t, tipo);
        const ultimo = t === tramos[tramos.length - 1];
        const tomas = t.activas
          .map((m) => ({ m, ...tomasEnTramo(m, t, hoy) }))
          .filter((x) => x.esperadas > 0);
        const notas = conNotas ? t.mediciones.filter((m) => m.notas?.trim()) : [];
        const delDiario = diario ? diarioEnTramo(diario, t) : [];
        return (
          <div key={t.desde}
            className={cn(enHoja ? "border-t border-gray-200 pt-1.5 break-inside-avoid" : "rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5")}>
            <p className={cn("font-semibold", enHoja ? "text-gray-900" : "text-sky-900")}>
              Etapa {n + 1} · {ultimo ? `desde el ${formatearFechaCorta(t.desde)} hasta hoy` : `del ${formatearFechaCorta(t.desde)} al ${formatearFechaCorta(t.hasta)}`}
            </p>
            {t.cambio && (
              <p className={cn("text-sm", enHoja ? "text-gray-800" : "text-sky-900")}>Tras 💊{t.numero}: {textoCambio(t.cambio)}</p>
            )}
            <p className={cn("text-sm", enHoja ? "text-gray-800" : "text-gray-700")}>
              <span className="font-medium">{propias ? "Pastillas: " : "Medicación: "}</span>
              {t.activas.length ? t.activas.map(etiquetaMed).join(" · ") : "ninguna apuntada"}
              {/* Que no se lea como que toma las dos dosis a la vez (revisión de código: «¿10 + 20 = 30 mg?») */}
              {repetidasEnTramo(t).length > 0 && <span className="text-amber-800"> ({repetidasEnTramo(t).join(", ")} figura dos veces a la vez en la app: comprobar si fue un cambio de dosis)</span>}
            </p>
            <p className={cn("text-sm", enHoja ? "text-gray-800" : "text-gray-800")}>
              <span className="font-medium">{cfg.corta} ({t.mediciones.length} {t.mediciones.length === 1 ? "vez" : "veces"}):</span>{" "}
              {cifras ? `${cifras.texto} ${cfg.unidad}.` : "pocas mediciones para sacar la media (hacen falta 3)."}
            </p>
            {tomas.length > 0 && (
              <p className="text-xs text-gray-600">
                {propias ? "Tomas marcadas" : "Tomas marcadas como dadas"}: {tomas.map((x) => x.marcadas === 0
                  // «0 de 10» se leía como «no se la ha tomado» (revisión de uso)
                  ? `${etiquetaMed(x.m)}: sin marcar en la app (0 de ${x.esperadas})`
                  : `${etiquetaMed(x.m)} ${x.marcadas} de ${x.esperadas}`).join(" · ")}
              </p>
            )}
            {delDiario.length > 0 && <p className="text-xs text-gray-700"><span className="font-medium">Diario:</span> {recuentoIncidencias(delDiario)}.</p>}
            {notas.length > 0 && (
              <p className="text-xs text-gray-700">
                <span className="font-medium">Notas:</span> {notas.map((m) => `${formatearFechaCorta(m.fecha)} «${m.notas!.trim()}»`).join(" · ")}
              </p>
            )}
          </div>
        );
      })}
      <p className={cn("text-xs", enHoja ? "text-gray-600" : "text-gray-600")}>
        {enHoja
          ? "Cifras apuntadas en casa, sin interpretar."
          : `Son las cifras apuntadas en cada etapa, sin interpretar. ${propias ? "Enséñaselas a tu médico" : "Enséñaselas al médico"}: es quien puede valorar si un cambio de medicación ha influido.`}
        {" "}Una toma sin marcar no quiere decir que no se {propias ? "tomara" : "diera"}.
      </p>
    </div>
  );
}
