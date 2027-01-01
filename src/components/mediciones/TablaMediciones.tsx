"use client";
import { Fragment, useState } from "react";
import type { Medicion, TipoMedicion } from "@/types";
import { TIPOS_MEDICION, ORDEN_TIPOS, formatearValor } from "@/lib/mediciones";
import { cn } from "@/lib/utils";
import { MarcaAviso } from "./MarcaAviso";
import { SeparadorCambio } from "./SeparadorCambio";
import { cambiosEntre, type CambioMedicacion } from "@/lib/tramosMedicacion";

const dmy = (f: string) => f.split("-").reverse().join("/");
const num = (n: number, dec: boolean) => n.toLocaleString("es-ES", { maximumFractionDigits: dec ? 1 : 0 });

interface FilaTabla { clave: string; fecha: string; hora: string; persona: string; porTipo: Partial<Record<TipoMedicion, Medicion[]>>; todas: Medicion[] }

// Una fila por fecha, hora y persona; una columna por tipo que tenga datos
function agrupar(lista: Medicion[]): FilaTabla[] {
  const mapa = new Map<string, FilaTabla>();
  for (const m of lista) {
    const clave = `${m.fecha}_${m.hora}_${m.persona}`;
    const fila = mapa.get(clave) ?? { clave, fecha: m.fecha, hora: m.hora, persona: m.persona, porTipo: {}, todas: [] };
    (fila.porTipo[m.tipo] ??= []).push(m);
    fila.todas.push(m);
    mapa.set(clave, fila);
  }
  return Array.from(mapa.values()).sort((a, b) => `${b.fecha}${b.hora}`.localeCompare(`${a.fecha}${a.hora}`));
}

// Media, mínimo y máximo por tipo (tensión: de la máxima y de la mínima por separado)
export function ResumenMediciones({ mediciones }: { mediciones: Medicion[] }) {
  const tipos = ORDEN_TIPOS.filter((t) => mediciones.some((m) => m.tipo === t));
  if (!tipos.length) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border border-beige-200 rounded-xl">
        <thead>
          <tr className="bg-beige-50 text-left text-gray-600">
            <th className="px-3 py-2">Medición</th><th className="px-3 py-2">Nº</th>
            <th className="px-3 py-2">Media</th><th className="px-3 py-2">Mínimo</th><th className="px-3 py-2">Máximo</th>
          </tr>
        </thead>
        <tbody>
          {tipos.map((t) => {
            const cfg = TIPOS_MEDICION[t];
            const l = mediciones.filter((m) => m.tipo === t);
            const est = (v: number[]) => ({ media: v.reduce((a, b) => a + b, 0) / v.length, min: Math.min(...v), max: Math.max(...v) });
            const a = est(l.map((m) => m.valor));
            const l2 = cfg.doble ? l.filter((m) => m.valor2 != null).map((m) => m.valor2 as number) : [];
            const b = l2.length ? est(l2) : null;
            const f = (x: number, y?: number) => `${num(x, cfg.decimales)}${b && y != null ? `/${num(y, false)}` : ""}`;
            return (
              <tr key={t} className="border-t border-beige-100">
                <td className="px-3 py-2">{cfg.emoji} {cfg.corta} <span className="text-gray-400">({cfg.unidad})</span></td>
                <td className="px-3 py-2">{l.length}</td>
                <td className="px-3 py-2">{f(a.media, b?.media)}</td>
                <td className="px-3 py-2">{f(a.min, b?.min)}</td>
                <td className="px-3 py-2">{f(a.max, b?.max)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="text-xs text-gray-400 mt-1">En la tensión se muestra «máxima/mínima».</p>
    </div>
  );
}

function FilaDetalle({ fila, columnas, onEditar, onEliminar, claveDe, delDia, conPersona }: {
  fila: FilaTabla; columnas: TipoMedicion[]; onEditar: (m: Medicion) => void; onEliminar: (m: Medicion) => void; claveDe?: (m: Medicion) => string;
  delDia?: (fecha: string) => string;
  conPersona: boolean;
}) {
  const [abierta, setAbierta] = useState(false);
  const [confirmar, setConfirmar] = useState<Medicion | null>(null);
  const notas = fila.todas.filter((m) => m.notas || m.registradaPor);
  return (
    <>
      <tr className="border-t border-beige-100 align-top">
        <td className="px-3 py-2 whitespace-nowrap">{dmy(fila.fecha)}<br /><span className="text-gray-500">{fila.hora}</span></td>
        {conPersona && <td className="px-3 py-2">{fila.persona}</td>}
        {columnas.map((t) => (
          <td key={t} className="px-3 py-2 whitespace-nowrap font-semibold text-gray-800">
            {fila.porTipo[t]
              ? fila.porTipo[t]!.map((m) => <span key={m.id} className="block">{formatearValor(m)} <MarcaAviso medicion={m} clave={claveDe?.(m)} className="font-semibold" /></span>)
              : <span className="text-gray-300 font-normal">–</span>}
          </td>
        ))}
        {delDia && <td className="px-3 py-2 text-sm text-sky-900 min-w-[9rem]">{delDia(fila.fecha)}</td>}
        <td className="px-1 py-1 print:hidden">
          <button onClick={() => setAbierta((a) => !a)} aria-expanded={abierta}
            className="min-h-[44px] px-3 text-sm font-medium text-gray-600 hover:text-sage-600">
            {abierta ? "Cerrar" : "Ver más"}
          </button>
        </td>
      </tr>
      {abierta && (
        <tr className="bg-beige-50 print:hidden">
          <td colSpan={columnas.length + 2 + (conPersona ? 1 : 0) + (delDia ? 1 : 0)} className="px-3 py-3 space-y-2">
            {notas.length === 0 && <p className="text-sm text-gray-500">Sin notas.</p>}
            {fila.todas.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{TIPOS_MEDICION[m.tipo].corta} {formatearValor(m)}</span>
                {(m.notas || m.registradaPor) && (
                  <span className="text-gray-500">
                    {m.notas}{m.notas && m.registradaPor ? " · " : ""}{m.registradaPor ? `Apuntado por ${m.registradaPor}` : ""}
                  </span>
                )}
                <button onClick={() => onEditar(m)} className="min-h-[44px] px-3 rounded-xl border border-beige-200 bg-white text-gray-700">Corregir</button>
                <button onClick={() => setConfirmar(m)} className={cn("min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50 text-red-700")}>Borrar</button>
              </div>
            ))}
            {confirmar && (
              <div className="flex items-center gap-2 flex-wrap text-sm">
                <span className="text-gray-600">¿Borrar {TIPOS_MEDICION[confirmar.tipo].corta} {formatearValor(confirmar)}?</span>
                <button onClick={() => setConfirmar(null)} className="min-h-[44px] px-3 rounded-xl border border-beige-200 bg-white text-gray-700">No</button>
                <button onClick={() => { onEliminar(confirmar); setConfirmar(null); }} className="min-h-[44px] px-3 rounded-xl border border-red-200 bg-red-50 text-red-700">Sí, borrar</button>
              </div>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

export function TablaMediciones({ mediciones, onEditar, onEliminar, claveDe, cambios = [], delDia }: {
  mediciones: Medicion[]; onEditar: (m: Medicion) => void; onEliminar: (m: Medicion) => void; claveDe?: (m: Medicion) => string;
  cambios?: CambioMedicacion[]; // cambios de medicación: una fila «💊 Desde el…» entre las mediciones de antes y las de después
  delDia?: (fecha: string) => string; // columna «Medicación ese día» (1-ene-2027)
}) {
  const columnas = ORDEN_TIPOS.filter((t) => mediciones.some((m) => m.tipo === t));
  const filas = agrupar(mediciones);
  // Sin columna «Persona» si todas son de la misma (en «Yo» siempre decía «Yo» y empujaba la medicación fuera de la pantalla)
  const conPersona = new Set(filas.map((f) => f.persona)).size > 1;
  const ancho = columnas.length + 2 + (conPersona ? 1 : 0) + (delDia ? 1 : 0);
  if (!filas.length) return <p className="text-gray-400 text-center py-6">No hay mediciones en este período.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border border-beige-200 bg-white">
        <thead>
          <tr className="bg-beige-50 text-left text-gray-600">
            <th className="px-3 py-2">Fecha</th>{conPersona && <th className="px-3 py-2">Persona</th>}
            {columnas.map((t) => (
              <th key={t} className="px-3 py-2 whitespace-nowrap">{TIPOS_MEDICION[t].corta}<br /><span className="text-xs font-normal text-gray-400">{TIPOS_MEDICION[t].unidad}</span></th>
            ))}
            {delDia && <th className="px-3 py-2">Medicación<br /><span className="text-xs font-normal text-gray-400">ese día</span></th>}
            <th className="print:hidden" />
          </tr>
        </thead>
        <tbody>
          {filas.map((f, i) => (
            <Fragment key={f.clave}>
              {/* Filas de la más nueva a la más antigua: el cambio va debajo de la primera medición con la medicación nueva */}
              {i > 0 && cambiosEntre(cambios, filas[i - 1].fecha, f.fecha).map((c) => (
                <tr key={`cambio-${c.fecha}`}><td colSpan={ancho} className="px-2 py-1.5"><SeparadorCambio cambio={c} /></td></tr>
              ))}
              <FilaDetalle fila={f} columnas={columnas} onEditar={onEditar} onEliminar={onEliminar} claveDe={claveDe} delDia={delDia} conPersona={conPersona} />
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
