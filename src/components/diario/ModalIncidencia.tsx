"use client";
import { useEffect, useRef, useState } from "react";
import { getSesion } from "@/hooks/useGrupo";
import { sumarDiasStr } from "@/lib/repeticion";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { cn, fechaLocal } from "@/lib/utils";
import { TIPOS_INCIDENCIA, ORDEN_TIPOS } from "@/lib/incidencias";
import type { Incidencia, TipoIncidencia } from "@/types";
import type { DatosIncidencia } from "@/hooks/useIncidencias";

function horaAhora() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onGuardar: (d: DatosIncidencia) => Promise<boolean>;
  editando?: Incidencia | null;   // si viene, el formulario sirve para cambiarla
}

export function ModalIncidencia({ abierto, onCerrar, onGuardar, editando }: Props) {
  const [tipo, setTipo] = useState<TipoIncidencia | null>(null);
  const [texto, setTexto] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [aviso, setAviso] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [enGrupo, setEnGrupo] = useState(false);
  // Si la persona ya tocó el día o la hora, elegir «Noche mala» no se los cambia
  const tocado = useRef(false);

  useEffect(() => { setEnGrupo(!!getSesion()); }, []);

  // Al abrir: vacío con la fecha y hora de ahora, o con los datos de la que se cambia
  useEffect(() => {
    if (!abierto) return;
    setTipo(editando?.tipo ?? null);
    setTexto(editando?.texto ?? "");
    setFecha(editando?.fecha ?? fechaLocal());
    setHora(editando?.hora ?? horaAhora());
    setAviso("");
    tocado.current = false;
  }, [abierto, editando]);

  const elegirTipo = (t: TipoIncidencia) => {
    setTipo(t);
    setAviso("");
    // Una noche mala se apunta casi siempre a la mañana siguiente: «anoche», sin hora
    // (antes quedaba a la hora de apuntarla, p. ej. 12:24, y así salía en el informe)
    if (t === "noche" && !editando && !tocado.current) {
      setFecha(new Date().getHours() < 15 ? sumarDiasStr(fechaLocal(), -1) : fechaLocal());
      setHora("");
    }
  };

  const guardar = async () => {
    if (!tipo) { setAviso("Elige qué ha pasado."); return; }
    if (tipo === "otra" && !texto.trim()) { setAviso("Cuenta en pocas palabras qué ha pasado."); return; }
    if (!fecha) { setAviso("Pon el día."); return; }
    if (fecha > fechaLocal()) { setAviso("El día no puede ser futuro."); return; }
    setGuardando(true);
    const ok = await onGuardar({ tipo, texto: texto.trim(), fecha, hora });
    setGuardando(false);
    if (ok) onCerrar();
    else setAviso("No se ha podido guardar. Comprueba la conexión e inténtalo otra vez.");
  };

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={editando ? "Cambiar lo apuntado" : "Apuntar en el diario"}>
      <div className="space-y-4">
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">¿Qué ha pasado?</p>
          <div className="grid grid-cols-2 gap-2">
            {ORDEN_TIPOS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => elegirTipo(t)}
                aria-pressed={tipo === t}
                className={cn(
                  "min-h-[48px] px-3 rounded-xl border text-sm font-medium text-left flex items-center gap-2",
                  tipo === t ? "bg-violet-600 text-white border-violet-600" : "bg-white border-beige-200 text-gray-700"
                )}
              >
                <span aria-hidden>{tipo === t ? "✓" : TIPOS_INCIDENCIA[t].emoji}</span>
                {TIPOS_INCIDENCIA[t].nombre}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-sm font-medium text-gray-700">
          Cuéntalo en pocas palabras {tipo === "otra" ? "" : <span className="font-normal text-gray-500">(si quieres)</span>}
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="Ej.: se levantó tres veces, desorientada"
            className="mt-1 w-full px-3 py-2 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-violet-300"
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-gray-700">
            Día
            <input type="date" value={fecha} max={fechaLocal()} onChange={(e) => { tocado.current = true; setFecha(e.target.value); }}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-beige-200 bg-white" />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Hora
            <input type="time" value={hora} onChange={(e) => { tocado.current = true; setHora(e.target.value); }}
              className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-beige-200 bg-white" />
          </label>
        </div>
        <p className="text-xs text-gray-600 -mt-2">
          {tipo === "noche" ? "Se apunta en el día en que empezó la noche. La hora, si quieres." : "Cambia el día y la hora si pasó antes."}
        </p>

        {aviso && <p role="alert" className="text-sm text-red-600">{aviso}</p>}

        <Button onClick={guardar} className="w-full" disabled={guardando}>
          {editando ? "Guardar cambios" : "Guardar en el diario"}
        </Button>
        <p className="text-xs text-gray-600 text-center">
          {enGrupo ? "Lo verán también las personas de tu grupo." : "Se guarda solo en este móvil."}
        </p>
      </div>
    </Modal>
  );
}
