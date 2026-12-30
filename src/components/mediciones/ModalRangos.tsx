"use client";
// «Valores de referencia»: las cifras que el médico le haya dado a cada persona.
// Se guardan solo en este móvil (decisión de Fran, 30-dic-2026); se dice claramente en la ventana.
import { useEffect, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Chip } from "./Chip";
import { useRangosMedicion } from "@/hooks/useRangosMedicion";
import {
  RANGOS_GENERALES, LIMITES_RANGOS, TENSION_MUY_ALTA_MAX, TENSION_MUY_ALTA_MIN, GLUCOSA_MUY_BAJA, GLUCOSA_MUY_ALTA,
  rangosDe, type RangosPersona,
} from "@/lib/avisosMedicion";
import { parsearNumero } from "@/lib/mediciones";

type Campo = keyof RangosPersona;
type Formulario = Record<Campo, string>;

const CLS_NUM = "w-20 px-3 py-2.5 rounded-xl border border-beige-200 focus:outline-none focus:ring-2 focus:ring-sage-300 text-gray-800 text-center text-base";

const aFormulario = (r: RangosPersona): Formulario =>
  Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)])) as Formulario;

function Num({ campo, form, onCambio, etiqueta }: { campo: Campo; form: Formulario; onCambio: (c: Campo, v: string) => void; etiqueta: string }) {
  return (
    <input
      type="text" inputMode="numeric" aria-label={etiqueta} value={form[campo]}
      onChange={(e) => onCambio(campo, e.target.value)} className={CLS_NUM}
    />
  );
}

function Fila({ texto, children }: { texto: string; children: React.ReactNode }) {
  return (
    <div className="text-base text-gray-700">
      <p className="mb-1">{texto}</p>
      <div className="flex items-center gap-2">{children}</div>
    </div>
  );
}

// opciones: una por persona, con su clave fija (personasMedicion) y el nombre que se ve
interface Props { abierto: boolean; onCerrar: () => void; opciones: { clave: string; etiqueta: string }[]; claveInicial?: string }

export function ModalRangos({ abierto, onCerrar, opciones, claveInicial }: Props) {
  const { rangos, guardarPersona } = useRangosMedicion();
  const lista = opciones.map((o) => o.clave);
  const etiqueta = (c: string) => opciones.find((o) => o.clave === c)?.etiqueta ?? c;
  const [persona, setPersona] = useState(lista[0] ?? "");
  const [form, setForm] = useState<Formulario>(aFormulario(RANGOS_GENERALES));
  const [error, setError] = useState("");
  const [guardado, setGuardado] = useState(false);

  // Al abrir, la persona elegida en la página (o la primera)
  useEffect(() => {
    if (!abierto) return;
    const p = claveInicial && lista.includes(claveInicial) ? claveInicial : lista[0];
    setPersona(p);
    setForm(aFormulario(rangosDe(rangos, p)));
    setError(""); setGuardado(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  const elegir = (p: string) => { setPersona(p); setForm(aFormulario(rangosDe(rangos, p))); setError(""); setGuardado(false); };
  const cambiar = (c: Campo, v: string) => { setForm((f) => ({ ...f, [c]: v })); setGuardado(false); };

  const guardar = () => {
    setError("");
    const valores = {} as RangosPersona;
    for (const c of Object.keys(RANGOS_GENERALES) as Campo[]) {
      const n = parsearNumero(form[c]);
      const [min, max] = LIMITES_RANGOS[c];
      if (n == null || n < min || n > max) {
        setError(`Hay una cifra fuera de lo posible (debe estar entre ${min} y ${max}). Revísala o pulsa «Volver a las generales».`);
        return;
      }
      valores[c] = Math.round(n);
    }
    if (valores.tensionBajaMax >= valores.tensionAltaMax || valores.tensionBajaMin >= valores.tensionAltaMin) {
      setError("En la tensión, «algo baja» tiene que ser menor que «algo alta»."); return;
    }
    if (valores.glucosaBaja >= valores.glucosaAltaAyunas || valores.glucosaAltaAyunas > valores.glucosaAlta) {
      setError("En el azúcar, «bajo» tiene que ser menor que «alto en ayunas», y este no mayor que «alto en cualquier momento»."); return;
    }
    if (valores.saturacionMuyBaja >= valores.saturacionBaja) {
      setError("En la saturación, «baja (atención hoy)» tiene que ser menor que «algo baja»."); return;
    }
    // Solo se guarda lo que difiere de las generales
    const propios: Partial<RangosPersona> = {};
    (Object.keys(valores) as Campo[]).forEach((c) => { if (valores[c] !== RANGOS_GENERALES[c]) propios[c] = valores[c]; });
    if (!guardarPersona(persona, Object.keys(propios).length ? propios : null)) {
      setError("No se ha podido guardar en este móvil."); return;
    }
    setGuardado(true);
  };

  // Vuelve a las generales y lo guarda ya (sin pedir otro «Guardar»)
  const generales = () => {
    setForm(aFormulario(RANGOS_GENERALES)); setError("");
    if (guardarPersona(persona, null)) setGuardado(true);
    else setError("No se ha podido guardar en este móvil.");
  };

  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Cifras para los avisos">
      <div className="space-y-5">
        <p className="text-base text-gray-700 leading-relaxed">
          La app avisa cuando una toma sale de estas cifras. Si el médico os ha dado otras, ponlas aquí. Si no, deja las generales.
        </p>
        <p className="text-sm text-gray-600 bg-beige-50 rounded-xl px-3 py-2">
          Estas cifras se guardan solo en este móvil. Si otro familiar también apunta tomas en el suyo, tiene que ponerlas allí también.
        </p>

        {lista.length > 1 && (
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">¿De quién?</p>
            <div className="flex flex-wrap gap-2">
              {lista.map((p) => <Chip key={p} activo={persona === p} onClick={() => elegir(p)}>{etiqueta(p)}</Chip>)}
            </div>
          </div>
        )}

        <fieldset className="space-y-2">
          <legend className="font-semibold text-gray-800 mb-1">🩺 Tensión (máxima / mínima)</legend>
          <Fila texto="Algo alta desde">
            <Num campo="tensionAltaMax" form={form} onCambio={cambiar} etiqueta="Tensión algo alta desde, máxima" />/
            <Num campo="tensionAltaMin" form={form} onCambio={cambiar} etiqueta="Tensión algo alta desde, mínima" />
          </Fila>
          <Fila texto="Algo baja si es menos de">
            <Num campo="tensionBajaMax" form={form} onCambio={cambiar} etiqueta="Tensión algo baja por debajo de, máxima" />/
            <Num campo="tensionBajaMin" form={form} onCambio={cambiar} etiqueta="Tensión algo baja por debajo de, mínima" />
          </Fila>
          <p className="text-sm text-gray-600">Siempre se avisa desde {TENSION_MUY_ALTA_MAX}/{TENSION_MUY_ALTA_MIN} (no se puede cambiar).</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-semibold text-gray-800 mb-1">🩸 Azúcar (mg/dL)</legend>
          <Fila texto="Bajo si es menos de"><Num campo="glucosaBaja" form={form} onCambio={cambiar} etiqueta="Azúcar bajo por debajo de" /></Fila>
          <Fila texto="Alto en ayunas o antes de comer, más de"><Num campo="glucosaAltaAyunas" form={form} onCambio={cambiar} etiqueta="Azúcar alto en ayunas, más de" /></Fila>
          <Fila texto="Alto en cualquier momento, más de"><Num campo="glucosaAlta" form={form} onCambio={cambiar} etiqueta="Azúcar alto en cualquier momento, más de" /></Fila>
          <p className="text-sm text-gray-600">Siempre se avisa por debajo de {GLUCOSA_MUY_BAJA} y desde {GLUCOSA_MUY_ALTA} (no se puede cambiar).</p>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="font-semibold text-gray-800 mb-1">🫁 Saturación (%)</legend>
          <Fila texto="Algo baja si es menos de"><Num campo="saturacionBaja" form={form} onCambio={cambiar} etiqueta="Saturación algo baja por debajo de" /></Fila>
          <Fila texto="Baja (atención hoy) desde"><Num campo="saturacionMuyBaja" form={form} onCambio={cambiar} etiqueta="Saturación baja, atención hoy, desde" /> o menos</Fila>
          <p className="text-sm text-gray-600">Con EPOC u otras enfermedades del pulmón, el médico suele dar cifras más bajas.</p>
        </fieldset>

        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {guardado && <p role="status" className="text-base font-medium text-sage-700">✓ Guardadas para {etiqueta(persona)}.</p>}

        <div className="flex flex-col gap-2 pt-1">
          <Button className="w-full" onClick={guardar}>Guardar</Button>
          <Button variante="secundario" className="w-full" onClick={generales}>Volver a las generales</Button>
          <Button variante="fantasma" className="w-full" onClick={onCerrar}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}
