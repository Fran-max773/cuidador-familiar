"use client";
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine,
} from "recharts";
import type { Medicion, TipoMedicion } from "@/types";
import { TIPOS_MEDICION } from "@/lib/mediciones";
import { formatearFechaCorta } from "@/lib/utils";
import { textoCambio, MAX_PUNTOS_GRAFICO, type CambioMedicacion } from "@/lib/tramosMedicacion";

const COLOR_PRINCIPAL = "#e11d48";
const COLOR_SECUNDARIO = "#5a8a5a";
const COLOR_CAMBIO = "#0369a1"; // sky-700: las marcas de medicación, distintas de las dos líneas

interface Props {
  tipo: TipoMedicion;
  mediciones: Medicion[]; // ya filtradas por tipo y persona
  // Cambios de medicación de esa persona (1-ene-2027). El número de la marca es su posición en esta lista,
  // para que coincida con el de las etapas (TramosMedicacion).
  cambios?: CambioMedicacion[];
  alto?: number;
}

export function GraficoMedicion({ tipo, mediciones, cambios = [], alto = 200 }: Props) {
  const cfg = TIPOS_MEDICION[tipo];
  const datos = [...mediciones]
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
    .slice(-MAX_PUNTOS_GRAFICO)
    .map((m, i) => ({
      i,
      fecha: m.fecha,
      etiqueta: formatearFechaCorta(m.fecha),
      detalle: `${formatearFechaCorta(m.fecha)}, ${m.hora}`,
      valor: m.valor,
      valor2: m.valor2 ?? undefined,
    }));

  if (datos.length < 2) {
    return (
      <p className="text-sm text-gray-400 text-center py-6">
        Cuando haya al menos dos mediciones verás aquí cómo evolucionan.
      </p>
    );
  }

  // Cada cambio se dibuja entre la última medición de antes y la primera de después (x = i - 0,5).
  // Solo los que caen entre dos puntos del gráfico; varios entre los mismos dos puntos van en una sola raya.
  const marcas: { x: number; numeros: number[]; cambios: CambioMedicacion[] }[] = [];
  cambios.forEach((c, k) => {
    const i = datos.findIndex((d) => d.fecha >= c.fecha);
    if (i <= 0) return;
    const previa = marcas.find((m) => m.x === i - 0.5);
    if (previa) { previa.numeros.push(k + 1); previa.cambios.push(c); }
    else marcas.push({ x: i - 0.5, numeros: [k + 1], cambios: [c] });
  });

  return (
    // Colores también al imprimir (los puntos de la leyenda son fondos, que el navegador quita por defecto)
    <div className="grafico-medicion" style={{ printColorAdjust: "exact", WebkitPrintColorAdjust: "exact" }}>
      <ResponsiveContainer width="100%" height={alto}>
        <LineChart data={datos} margin={{ top: marcas.length ? 22 : 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="#f4f0e8" vertical={false} />
          <XAxis dataKey="i" type="number" domain={[0, datos.length - 1]} ticks={datos.map((d) => d.i)}
            tickFormatter={(i: number) => datos[i]?.etiqueta ?? ""} padding={{ left: 10, right: 10 }}
            tick={{ fontSize: 12, fill: "#8a8a8a" }} axisLine={false} tickLine={false}
            interval="preserveStartEnd" minTickGap={16} />
          <YAxis tick={{ fontSize: 12, fill: "#8a8a8a" }} axisLine={false} tickLine={false}
            domain={["auto", "auto"]} width={44} />
          <Tooltip
            labelFormatter={(_, payload) => payload?.[0]?.payload?.detalle ?? ""}
            formatter={(value: number, name: string) => [
              `${value.toLocaleString("es-ES")} ${cfg.unidad}`,
              cfg.doble ? (name === "valor" ? "Máxima" : "Mínima") : cfg.corta,
            ]}
            contentStyle={{ borderRadius: 12, border: "none", boxShadow: "0 4px 16px rgba(0,0,0,0.1)" }}
          />
          {marcas.map((m) => (
            <ReferenceLine key={m.x} x={m.x} stroke={COLOR_CAMBIO} strokeDasharray="4 3" strokeWidth={1.5}
              label={{ value: `💊${m.numeros.join(",")}`, position: "top", fill: COLOR_CAMBIO, fontSize: 12, fontWeight: 600 }} />
          ))}
          <Line type="monotone" dataKey="valor" stroke={COLOR_PRINCIPAL} strokeWidth={2.5}
            dot={{ r: 3.5 }} activeDot={{ r: 5 }} isAnimationActive={false} />
          {cfg.doble && (
            <Line type="monotone" dataKey="valor2" stroke={COLOR_SECUNDARIO} strokeWidth={2.5}
              dot={{ r: 3.5 }} activeDot={{ r: 5 }} isAnimationActive={false} />
          )}
        </LineChart>
      </ResponsiveContainer>
      {cfg.doble && (
        <div className="flex justify-center gap-4 mt-1">
          {[{ color: COLOR_PRINCIPAL, texto: "Máxima" }, { color: COLOR_SECUNDARIO, texto: "Mínima" }].map(({ color, texto }) => (
            <div key={texto} className="flex items-center gap-1.5">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
              <span className="text-xs text-gray-500">{texto}</span>
            </div>
          ))}
        </div>
      )}
      {marcas.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm text-sky-900">
          {marcas.flatMap((m) => m.cambios.map((c, j) => (
            <li key={`${m.x}-${j}`}>
              <b>💊{m.numeros[j]} · {formatearFechaCorta(c.fecha)}:</b> {textoCambio(c)}
            </li>
          )))}
        </ul>
      )}
      {mediciones.length > 30 && (
        <p className="text-xs text-gray-400 text-center mt-1">Se muestran las 30 mediciones más recientes.</p>
      )}
    </div>
  );
}
