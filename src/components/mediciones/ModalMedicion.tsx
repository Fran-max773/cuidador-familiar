"use client";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { useMiembros } from "@/hooks/useMiembros";
import type { SesionGrupo } from "@/hooks/useGrupo";
import type { Medicion, PerfilFamiliar, TipoMedicion } from "@/types";
import {
  TIPOS_MEDICION, ORDEN_TIPOS, parsearNumero, fechaLocalHoy, horaLocalAhora,
} from "@/lib/mediciones";
import { cn } from "@/lib/utils";
import { Chip } from "./Chip";
import { AvisoGuardado } from "./AvisoGuardado";
import { evaluarMedicion, rangosDe, type Aviso } from "@/lib/avisosMedicion";
import { leerRangos } from "@/hooks/useRangosMedicion";
import { claveDe, elegirPersonas, CLAVE_YO, type Personas } from "@/lib/personasMedicion";

const CLS_INPUT = "w-full px-4 py-3 rounded-xl border border-beige-200 focus:outline-none focus:ring-2 focus:ring-sage-300 text-gray-800";

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  onGuardar: (datos: Omit<Medicion, "id" | "registradaPor" | "privada">, compartir: boolean) => Promise<boolean>;
  sesion: SesionGrupo | null;
  personasPrevias: string[];
  tipoInicial?: TipoMedicion;
  medicionInicial?: Medicion | null; // si viene, el formulario es para corregirla
  // Desde las pestañas de Mediciones: con quién empieza elegido ("" = «Otra persona», que se escribe)
  personaInicial?: string;
  esCuidada?: boolean; // la de la pestaña es la persona cuidada (se comparte con el grupo por defecto)
  personas?: Personas; // quién es quién (para usar las cifras de la persona aunque tenga varios nombres)
}

export function ModalMedicion({ abierto, onCerrar, onGuardar, sesion, personasPrevias, tipoInicial = "tension", medicionInicial = null, personaInicial, esCuidada, personas }: Props) {
  const editando = !!medicionInicial;
  const miembros = useMiembros();
  const [nombreFamiliar, setNombreFamiliar] = useState("");

  const [tipo, setTipo] = useState<TipoMedicion>(tipoInicial);
  const [persona, setPersona] = useState("");
  const [otraPersona, setOtraPersona] = useState(false);
  const [valor, setValor] = useState("");
  const [valor2, setValor2] = useState("");
  const [fecha, setFecha] = useState("");
  const [hora, setHora] = useState("");
  const [notas, setNotas] = useState("");
  const [compartir, setCompartir] = useState(true);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  // Aviso tras guardar una toma de hoy fuera de sus cifras (la ventana no se cierra sola)
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [tituloAviso, setTituloAviso] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem("cf_perfil");
      if (raw) setNombreFamiliar((JSON.parse(raw) as PerfilFamiliar).nombre?.trim() ?? "");
    } catch { /* ignorar */ }
  }, [abierto]);

  const familiar = nombreFamiliar || "Mi familiar";
  const yo = sesion?.miNombre || "Yo";

  const opciones: { valor: string; etiqueta: string }[] = [];
  const anadir = (valor: string, etiqueta = valor) => {
    if (valor && !opciones.some((o) => o.valor === valor)) opciones.push({ valor, etiqueta });
  };
  anadir(familiar, nombreFamiliar ? `${nombreFamiliar} (familiar)` : "Mi familiar");
  anadir(yo, sesion ? `Yo (${yo})` : "Yo");
  miembros.forEach((m) => anadir(m));
  personasPrevias.forEach((p) => anadir(p));

  // Al abrir: fecha/hora actuales y formulario limpio; la persona por defecto es el familiar.
  // Solo al pasar de cerrada a abierta (revisión de código 30-dic): si cambiaba personaInicial con la ventana
  // abierta (Realtime, la primera de «Otros»), se vaciaba lo escrito y desaparecía el aviso.
  const estabaAbierto = useRef(false);
  useEffect(() => {
    const acabaDeAbrir = abierto && !estabaAbierto.current;
    estabaAbierto.current = abierto;
    if (!acabaDeAbrir) return;
    setError("");
    setAviso(null);
    if (medicionInicial) {
      const m = medicionInicial;
      const fmt = (n: number | null | undefined) => n == null ? "" : String(n).replace(".", ",");
      setTipo(m.tipo);
      setPersona(m.persona);
      setOtraPersona(false);
      setCompartir(!m.privada);
      setValor(fmt(m.valor)); setValor2(fmt(m.valor2)); setNotas(m.notas ?? "");
      setFecha(m.fecha); setHora(m.hora);
      return;
    }
    setTipo(tipoInicial);
    if (personaInicial === undefined) {
      setPersona(""); setOtraPersona(false); setCompartir(true);
    } else {
      // Las del cuidador u otras personas, privadas por defecto (como al elegirlas a mano)
      setPersona(personaInicial); setOtraPersona(personaInicial === ""); setCompartir(!!esCuidada);
    }
    setValor(""); setValor2(""); setNotas("");
    setFecha(fechaLocalHoy());
    setHora(horaLocalAhora());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const personaElegida = persona || familiar;
  const cfg = TIPOS_MEDICION[tipo];

  const anadirNota = (s: string) =>
    setNotas((n) => (!n.trim() ? s : n.includes(s) ? n : `${n.trim()}, ${s}`));

  // «Repetir la toma»: mismo tipo y persona, números y nota vacíos, hora de ahora
  const repetirToma = () => {
    setAviso(null); setError("");
    setValor(""); setValor2(""); setNotas("");
    setFecha(fechaLocalHoy()); setHora(horaLocalAhora());
  };

  const handleGuardar = async () => {
    setError("");
    const v = parsearNumero(valor);
    const v2 = cfg.doble ? parsearNumero(valor2) : null;
    const quien = personaElegida.trim();

    if (!quien) { setError("Indica a quién se le ha tomado."); return; }
    if (v == null) { setError(cfg.doble ? "Escribe la tensión máxima." : "Escribe el valor."); return; }
    if (cfg.doble && v2 == null) { setError("Escribe la tensión mínima."); return; }
    const fuera = (n: number) => n < cfg.min || n > cfg.max;
    if (fuera(v) || (v2 != null && fuera(v2))) {
      setError("Ese número no parece correcto. Revisa que esté bien escrito.");
      return;
    }
    if (cfg.doble && v2 != null && v2 >= v) {
      setError("La máxima tiene que ser mayor que la mínima. ¿Puede que estén al revés?");
      return;
    }
    if (!fecha || !hora) { setError("Indica la fecha y la hora."); return; }

    setGuardando(true);
    const datos = { tipo, valor: v, valor2: v2, persona: quien, fecha, hora, notas: notas.trim() };
    const ok = await onGuardar(datos, !!sesion && compartir);
    setGuardando(false);
    if (ok) {
      // Solo en tomas nuevas de hoy: decir «repítela» de una toma del martes no tiene sentido (allí basta la marca)
      const quienEs = personas ?? elegirPersonas(nombreFamiliar, [], sesion?.miNombre ?? null, miembros);
      const clave = claveDe({ persona: quien, privada: !(!!sesion && compartir), registradaPor: yo }, quienEs);
      const tuya = clave === CLAVE_YO;
      // Solo tomas nuevas de hoy y recientes (2 h): decir «repítela» de la de esta mañana apuntada por la noche no tiene sentido
      const [hh, mm] = hora.split(":").map(Number);
      const ahora = new Date();
      const minutos = ahora.getHours() * 60 + ahora.getMinutes() - (hh * 60 + mm);
      const reciente = fecha === fechaLocalHoy() && minutos >= -15 && minutos <= 120;
      const a = !editando && reciente ? evaluarMedicion(datos, rangosDe(leerRangos(), clave), tuya) : null;
      if (a) {
        // Revisión de uso: el aviso debe decir de quién es la toma
        const nombreTipo = cfg.corta.toLowerCase();
        setTituloAviso(tuya ? `✓ Guardada: tu ${nombreTipo}` : `✓ Guardada: ${nombreTipo} de ${quien}`);
        setAviso(a);
      } else onCerrar();
    }
    else setError("No se ha podido guardar. Comprueba tu conexión e inténtalo de nuevo.");
  };

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo={aviso ? tituloAviso : editando ? "Corregir medición" : "Añadir medición"}>
      {aviso ? (
        <AvisoGuardado aviso={aviso} onEntendido={onCerrar} onRepetir={repetirToma} />
      ) : (
      <div className="space-y-5">
        {/* Para quién se apunta, bien visible: que no se mezclen las del cuidador con las del familiar */}
        <p className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-2.5 text-[17px] text-gray-800">
          Apuntando para: <b>{otraPersona ? (persona.trim() || "otra persona (escribe su nombre)") : personaElegida === yo ? `ti (${yo})` : personaElegida}</b>
        </p>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">¿Qué has medido?</label>
          <div className="grid grid-cols-2 gap-2">
            {ORDEN_TIPOS.map((t) => (
              <Chip key={t} activo={tipo === t} onClick={() => { setTipo(t); setError(""); }}>
                <span className="mr-1">{TIPOS_MEDICION[t].emoji}</span>{TIPOS_MEDICION[t].corta}
              </Chip>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">¿A quién?</label>
          <div className="flex flex-wrap gap-2">
            {opciones.map((o) => (
              <Chip
                key={o.valor}
                activo={!otraPersona && personaElegida === o.valor}
                onClick={() => { setOtraPersona(false); setPersona(o.valor); setCompartir(o.valor === familiar); }}
              >
                {o.etiqueta}
              </Chip>
            ))}
            <Chip activo={otraPersona} onClick={() => { setOtraPersona(true); setPersona(""); setCompartir(false); }}>
              Otra persona
            </Chip>
          </div>
          {otraPersona && (
            <input
              type="text"
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              placeholder="Nombre (ej: Tía Carmen)"
              className={cn(CLS_INPUT, "mt-2")}
              autoFocus
            />
          )}
        </div>

        {cfg.doble ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Máxima (alta)</label>
              <input type="text" inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value)}
                placeholder="120" className={CLS_INPUT} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Mínima (baja)</label>
              <input type="text" inputMode="numeric" value={valor2} onChange={(e) => setValor2(e.target.value)}
                placeholder="80" className={CLS_INPUT} />
            </div>
            <p className="col-span-2 text-xs text-gray-400 -mt-1">En mmHg. Si el aparato da también el pulso, puedes apuntarlo aparte como «Pulso».</p>
          </div>
        ) : (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Valor ({cfg.unidad})</label>
            <input
              type="text"
              inputMode={cfg.decimales ? "decimal" : "numeric"}
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder={cfg.placeholder}
              className={CLS_INPUT}
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
            <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={CLS_INPUT} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Hora</label>
            <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} className={CLS_INPUT} />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Nota (opcional)</label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {cfg.sugerenciasNota.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => anadirNota(s)}
                className="px-2.5 py-1.5 rounded-full text-xs border border-beige-200 text-gray-500 hover:bg-beige-100 transition-colors"
              >
                + {s}
              </button>
            ))}
          </div>
          <input type="text" value={notas} onChange={(e) => setNotas(e.target.value)}
            placeholder="Ej: estaba nervioso, se tomó la pastilla tarde…" className={CLS_INPUT} />
        </div>

        {sesion && !editando && (
          <button
            type="button"
            role="switch"
            aria-checked={compartir}
            onClick={() => setCompartir((c) => !c)}
            className="w-full flex items-center gap-3 rounded-xl border border-beige-200 px-4 py-3 text-left hover:bg-beige-50 transition-colors"
          >
            <span className={cn(
              "relative w-11 h-6 rounded-full flex-shrink-0 transition-colors",
              compartir ? "bg-sage-500" : "bg-gray-300"
            )}>
              <span className={cn(
                "absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform",
                compartir && "translate-x-5"
              )} />
            </span>
            <span className="flex-1">
              <span className="block text-sm font-medium text-gray-800">Compartir con el grupo</span>
              <span className="block text-xs text-gray-500">
                {compartir
                  ? "La verán todos los miembros del grupo familiar."
                  : "🔒 Solo se guarda en este dispositivo. Nadie más la verá."}
              </span>
            </span>
          </button>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex gap-3 pt-1">
          <Button variante="secundario" className="flex-1" onClick={onCerrar}>Cancelar</Button>
          <Button className="flex-1" onClick={handleGuardar} disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar"}
          </Button>
        </div>
      </div>
      )}
    </Modal>
  );
}
