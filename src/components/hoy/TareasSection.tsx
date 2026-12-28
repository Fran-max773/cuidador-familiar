"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Plus, Clock, ChevronDown, Bell, CalendarDays } from "lucide-react";
import { useTareas, type NuevaRepeticion, type Proxima } from "@/hooks/useTareas";
import { useMiembros } from "@/hooks/useMiembros";
import { getSesion } from "@/hooks/useGrupo";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";
import { useBorradoDiferido } from "@/hooks/useBorradoDiferido";
import { AvisoDeshacer } from "@/components/ui/AvisoDeshacer";
import { BotonAnadir } from "@/components/ui/BotonAnadir";
import { BotonOpciones, BotonOpcion, PanelOpciones } from "@/components/ui/Opciones";
import { CabeceraPlegable, type PropsPlegable, type TonoResumen } from "@/components/hoy/CabeceraPlegable";
import { aFecha, sumarDiasStr, describirRepeticion, fechaProxima, DIAS_CORTOS } from "@/lib/repeticion";
import type { Tarea, TareaRepetida } from "@/types";

const MAX_PENDIENTES_VISIBLES = 5;
const ERROR_GUARDAR = "No se ha podido guardar. Comprueba la conexión e inténtalo otra vez.";
// Días de la semana en orden español (lunes primero); el valor es el de Date.getDay()
const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0];

type Cuando = "hoy" | "manana" | "otro";
type Repite = "no" | TareaRepetida["frecuencia"];

function etiquetaDiaPasado(fecha: string) {
  const meses = ["ene","feb","mar","abr","may","jun","jul","ago","sep","oct","nov","dic"];
  const [a, m, d] = fecha.split("-").map(Number);
  const dia = new Date(a, m - 1, d);
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const dias = Math.round((hoy.getTime() - dia.getTime()) / 86400000);
  const corta = `${d} ${meses[m - 1]}`;
  return dias === 1 ? `Ayer · ${corta}` : `Hace ${dias} días · ${corta}`;
}

// Botón redondeado para elegir una opción (para cuándo, si se repite, días de la semana)
function Pastilla({ activa, onClick, children, className }: {
  activa: boolean; onClick: () => void; children: ReactNode; className?: string;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      aria-pressed={activa}
      className={cn(
        "min-h-[40px] px-3 rounded-full border text-sm",
        activa ? "bg-sage-600 text-white border-sage-600 font-semibold" : "bg-white border-beige-200 text-gray-700",
        className
      )}
    >
      {activa && <span aria-hidden>✓ </span>}{children}
    </button>
  );
}

// Fila de pastillas para elegir a quién se asigna una tarea ("Libre" + cada miembro)
function SelectorAsignacion({
  miembros, valor, onCambiar,
}: { miembros: string[]; valor: string; onCambiar: (v: string) => void }) {
  return (
    <div className="flex gap-2 flex-wrap">
      <button
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => onCambiar("")}
        className={cn(
          "text-xs px-3 py-1.5 rounded-full border transition-colors",
          valor === "" ? "bg-sage-500 text-white border-sage-500" : "border-beige-200 text-gray-600 hover:bg-beige-100"
        )}
      >
        Libre
      </button>
      {miembros.map((m) => (
        <button
          key={m}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onCambiar(m)}
          className={cn(
            "text-xs px-3 py-1.5 rounded-full border transition-colors",
            valor === m ? "bg-sky-500 text-white border-sky-500" : "border-beige-200 text-gray-600 hover:bg-beige-100"
          )}
        >
          {m}
        </button>
      ))}
    </div>
  );
}

// ¿Se repite? Cada día · Cada semana (qué días) · Cada mes (qué día del mes)
function SelectorRepeticion({ repite, dias, diaMes, conNo, onRepite, onDias, onDiaMes }: {
  repite: Repite; dias: number[]; diaMes: number; conNo: boolean;
  onRepite: (r: Repite) => void; onDias: (d: number[]) => void; onDiaMes: (n: number) => void;
}) {
  const alternarDia = (d: number) => onDias(dias.includes(d) ? dias.filter((x) => x !== d) : [...dias, d]);
  return (
    <div className="space-y-2">
      <div className="flex gap-2 flex-wrap">
        {conNo && <Pastilla activa={repite === "no"} onClick={() => onRepite("no")}>No</Pastilla>}
        <Pastilla activa={repite === "dia"} onClick={() => onRepite("dia")}>Cada día</Pastilla>
        <Pastilla activa={repite === "semana"} onClick={() => onRepite("semana")}>Cada semana</Pastilla>
        <Pastilla activa={repite === "mes"} onClick={() => onRepite("mes")}>Cada mes</Pastilla>
      </div>
      {repite === "semana" && (
        <div>
          <p className="text-xs text-gray-500 mb-1">Qué días:</p>
          <div className="flex gap-1.5 flex-wrap">
            {ORDEN_SEMANA.map((d) => (
              <Pastilla key={d} activa={dias.includes(d)} onClick={() => alternarDia(d)} className="min-w-[44px] px-2">
                {DIAS_CORTOS[d]}
              </Pastilla>
            ))}
          </div>
        </div>
      )}
      {repite === "mes" && (
        <label className="flex items-center gap-2 text-sm text-gray-700 flex-wrap">
          El día
          <select
            value={diaMes}
            onChange={(e) => onDiaMes(Number(e.target.value))}
            className="min-h-[40px] px-2 rounded-lg border border-beige-200 bg-white"
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          de cada mes
          {diaMes > 28 && <span className="text-xs text-gray-500 w-full">En los meses más cortos, el último día.</span>}
        </label>
      )}
    </div>
  );
}

// «Pasar a otro día»: Mañana, Pasado mañana u otro día del calendario
function ElegirDia({ valor, min, manana, pasado, onCambiar, onGuardar, onCancelar }: {
  valor: string; min: string; manana: string; pasado: string;
  onCambiar: (v: string) => void; onGuardar: () => void; onCancelar: () => void;
}) {
  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-700">¿A qué día la pasas?</p>
      <div className="flex gap-2 flex-wrap">
        <Pastilla activa={valor === manana} onClick={() => onCambiar(manana)}>Mañana</Pastilla>
        <Pastilla activa={valor === pasado} onClick={() => onCambiar(pasado)}>Pasado mañana</Pastilla>
      </div>
      <label className="block text-sm text-gray-700">
        U otro día:
        <input
          type="date"
          value={valor}
          min={min}
          onChange={(e) => onCambiar(e.target.value)}
          className="mt-1 w-full min-h-[44px] px-3 rounded-xl border border-beige-200 bg-white"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <BotonOpcion onClick={onGuardar} className="text-center">Guardar</BotonOpcion>
        <BotonOpcion onClick={onCancelar} className="text-center">Cancelar</BotonOpcion>
      </div>
    </div>
  );
}

export function TareasSection({ abierta, onAlternar }: PropsPlegable) {
  const {
    tareas, pendientesAnteriores, proximas, masAdelante, reglasActivas, reglaDe, hoy,
    agregar, agregarRepetida, cambiarRepetida, dejarDeRepetir, borrarYNoRepetir, moverDia,
    toggleCompletar, descartar, editar, eliminar, togglePrioridad, archivar,
  } = useTareas({ generar: true });
  const miembros = useMiembros();
  const miNombre = getSesion()?.miNombre ?? "";
  const manana = sumarDiasStr(hoy, 1);

  // ── Tarea nueva ──
  const [nuevaTarea, setNuevaTarea] = useState("");
  const [asignacionNueva, setAsignacionNueva] = useState("");
  const [cuando, setCuando] = useState<Cuando>("hoy");
  const [fechaOtro, setFechaOtro] = useState("");
  const [repite, setRepite] = useState<Repite>("no");
  const [diasNueva, setDiasNueva] = useState<number[]>([]);
  const [diaMesNueva, setDiaMesNueva] = useState(1);
  const [errorNueva, setErrorNueva] = useState("");
  const [guardando, setGuardando] = useState(false);

  // ── Editar, opciones y mensajes ──
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [textoEdicion, setTextoEdicion] = useState("");
  const [asignacionEdicion, setAsignacionEdicion] = useState("");
  const [opcionesDe, setOpcionesDe] = useState<string | null>(null);
  const [modo, setModo] = useState<null | "mover" | "repeticion" | "borrarTodo">(null);
  const [fechaMover, setFechaMover] = useState("");
  const [repEdicion, setRepEdicion] = useState<{ repite: Repite; dias: number[]; diaMes: number }>({ repite: "dia", dias: [], diaMes: 1 });
  const [mensaje, setMensaje] = useState("");
  const [verTodasPendientes, setVerTodasPendientes] = useState(false);
  const [verProximas, setVerProximas] = useState(false);
  const [verRepetidas, setVerRepetidas] = useState(false);

  useEffect(() => {
    if (!mensaje) return;
    const t = setTimeout(() => setMensaje(""), 8000);
    return () => clearTimeout(t);
  }, [mensaje]);

  const fechaNueva = cuando === "hoy" ? hoy : cuando === "manana" ? manana : fechaOtro;
  // Las opciones de día y repetición solo salen al empezar a escribir: la tarjeta sigue corta
  const verExtras = nuevaTarea.trim().length > 0 || cuando !== "hoy" || repite !== "no";

  const elegirRepite = (r: Repite) => {
    setRepite(r);
    setErrorNueva("");
    const base = fechaNueva || hoy;
    if (r === "semana" && diasNueva.length === 0) setDiasNueva([aFecha(base).getDay()]);
    if (r === "mes") setDiaMesNueva(aFecha(base).getDate());
  };

  const reiniciarNueva = () => {
    setNuevaTarea(""); setAsignacionNueva(""); setCuando("hoy"); setFechaOtro("");
    setRepite("no"); setDiasNueva([]); setErrorNueva("");
  };

  const handleAgregar = async () => {
    const texto = nuevaTarea.trim();
    if (!texto || guardando) return;
    if (cuando === "otro" && (!fechaOtro || fechaOtro < hoy)) { setErrorNueva("Elige un día de hoy en adelante."); return; }
    if (repite === "semana" && diasNueva.length === 0) { setErrorNueva("Marca al menos un día de la semana."); return; }
    setGuardando(true);
    let ok: boolean;
    let aviso = "";
    if (repite === "no") {
      ok = await agregar(texto, "normal", asignacionNueva, fechaNueva);
      if (fechaNueva !== hoy) {
        aviso = `Guardada para ${fechaProxima(fechaNueva, hoy).toLowerCase()}. La verás en «Próximos días».`;
        setVerProximas(true);
      }
    } else {
      const rep: NuevaRepeticion = {
        frecuencia: repite, diasSemana: repite === "semana" ? diasNueva : [], diaMes: repite === "mes" ? diaMesNueva : null,
      };
      ok = await agregarRepetida(texto, asignacionNueva, fechaNueva, rep);
      aviso = `Guardada: se repite ${describirRepeticion(rep)}. La ves en «Se repiten».`;
      setVerRepetidas(true);
    }
    setGuardando(false);
    if (!ok) { setErrorNueva(ERROR_GUARDAR); return; }
    reiniciarNueva();
    if (aviso) setMensaje(aviso);
  };

  const handleEditar = async (id: string) => {
    if (!textoEdicion.trim()) return;
    setEditandoId(null);
    const ok = await editar(id, textoEdicion.trim(), asignacionEdicion);
    if (!ok) setMensaje(ERROR_GUARDAR);
  };

  const cerrarOpciones = () => { setOpcionesDe(null); setModo(null); };
  const abrirOpciones = (clave: string) => {
    setModo(null);
    setOpcionesDe((actual) => (actual === clave ? null : clave));
  };
  const empezarEdicion = (t: Tarea) => {
    cerrarOpciones();
    setEditandoId(t.id); setTextoEdicion(t.texto); setAsignacionEdicion(t.asignadaA ?? "");
  };
  const empezarMover = (t: Tarea) => {
    setModo("mover");
    setFechaMover(t.fecha > hoy ? t.fecha : manana);
  };
  const guardarMover = async (t: Tarea) => {
    if (!fechaMover || fechaMover < hoy) { setMensaje("Elige un día de hoy en adelante."); return; }
    cerrarOpciones();
    if (fechaMover === t.fecha) return;
    const ok = await moverDia(t.id, fechaMover);
    if (!ok) { setMensaje("No se ha podido cambiar el día (puede que esa tarea ya esté apuntada ese día)."); return; }
    if (fechaMover !== hoy) setVerProximas(true);
    setMensaje(fechaMover === hoy ? "Pasada a hoy." : `Pasada a ${fechaProxima(fechaMover, hoy).toLowerCase()}. La verás en «Próximos días».`);
  };
  const hacerHoy = async (t: Tarea) => {
    cerrarOpciones();
    const ok = await moverDia(t.id, hoy);
    setMensaje(ok ? "Pasada a hoy." : ERROR_GUARDAR);
  };
  const empezarRepeticion = (r: TareaRepetida) => {
    setModo("repeticion");
    setRepEdicion({ repite: r.frecuencia, dias: r.diasSemana, diaMes: r.diaMes ?? aFecha(hoy).getDate() });
  };
  const guardarRepeticion = async (r: TareaRepetida) => {
    if (repEdicion.repite === "no") return;
    if (repEdicion.repite === "semana" && repEdicion.dias.length === 0) { setMensaje("Marca al menos un día de la semana."); return; }
    const rep: NuevaRepeticion = {
      frecuencia: repEdicion.repite, diasSemana: repEdicion.repite === "semana" ? repEdicion.dias : [],
      diaMes: repEdicion.repite === "mes" ? repEdicion.diaMes : null,
    };
    cerrarOpciones();
    const ok = await cambiarRepetida(r.id, rep);
    setMensaje(ok ? `Cambiado: ahora se repite ${describirRepeticion(rep)}.` : ERROR_GUARDAR);
  };
  const borrarTodo = async (t: Tarea, r: TareaRepetida) => {
    cerrarOpciones();
    const ok = await borrarYNoRepetir(t.id, r.id);
    setMensaje(ok ? `«${r.texto}» borrada y ya no se repite. Lo de días anteriores sigue en el historial.` : ERROR_GUARDAR);
  };
  const pararRepeticion = async (r: TareaRepetida) => {
    cerrarOpciones();
    const ok = await dejarDeRepetir(r.id);
    setMensaje(ok ? `«${r.texto}» ya no se repite. Lo ya apuntado sigue en el historial.` : ERROR_GUARDAR);
  };

  const borrado = useBorradoDiferido(eliminar);
  const visibles = tareas.filter((t) => t.id !== borrado.idOculto);
  const pendientes = visibles.filter((t) => !t.completada);
  const completadas = visibles.filter((t) => t.completada);
  const misAsignadas = pendientes.filter((t) => miNombre && t.asignadaA === miNombre);
  const proximasVisibles = proximas.filter((p) => p.tarea.id !== borrado.idOculto);

  // «Añadir» con la tarjeta plegada: la despliega y deja el cursor en el campo de la tarea nueva
  const campoNueva = useRef<HTMLInputElement>(null);
  const [enfocarNueva, setEnfocarNueva] = useState(false);
  useEffect(() => {
    if (abierta && enfocarNueva) { campoNueva.current?.focus({ preventScroll: true }); setEnfocarNueva(false); }
  }, [abierta, enfocarNueva]);
  const pulsarAnadir = () => { if (!abierta) onAlternar(); setEnfocarNueva(true); };

  // ── Resumen para la tarjeta plegada ──
  const anteriores = pendientesAnteriores.filter((t) => t.id !== borrado.idOculto).length;
  // «1 para hoy y 1 de días anteriores»: que quede claro que son 2 tareas distintas
  const deAntes = anteriores > 0 ? ` · ${anteriores} sin hacer de días anteriores` : "";
  const siguiente = proximasVisibles[0];
  const yLuego = siguiente ? ` · ${fechaProxima(siguiente.fecha, hoy).toLowerCase()}: ${siguiente.texto}` : "";
  let resumen: string;
  let tono: TonoResumen = "normal";
  if (pendientes.length > 0) {
    const tuyas = misAsignadas.length > 0 ? ` (${misAsignadas.length === 1 ? "1 tuya" : `${misAsignadas.length} tuyas`})` : "";
    const yAntes = anteriores > 0 ? ` y ${anteriores} de días anteriores` : "";
    resumen = `${pendientes.length} para hoy${tuyas}${yAntes}`;
  } else if (visibles.length > 0) {
    resumen = `✓ Todo hecho hoy${deAntes}`;
    tono = anteriores > 0 ? "normal" : "hecho";
  } else {
    resumen = `Sin tareas para hoy${deAntes || yLuego}`;
  }

  const panelRepeticion = (r: TareaRepetida) => (
    <div className="space-y-3">
      <p className="text-sm font-medium text-gray-700">¿Cada cuánto se repite «{r.texto}»?</p>
      <SelectorRepeticion
        repite={repEdicion.repite} dias={repEdicion.dias} diaMes={repEdicion.diaMes} conNo={false}
        onRepite={(x) => setRepEdicion((p) => ({ ...p, repite: x, dias: x === "semana" && p.dias.length === 0 ? [aFecha(hoy).getDay()] : p.dias }))}
        onDias={(dias) => setRepEdicion((p) => ({ ...p, dias }))}
        onDiaMes={(diaMes) => setRepEdicion((p) => ({ ...p, diaMes }))}
      />
      <div className="grid grid-cols-2 gap-2">
        <BotonOpcion onClick={() => guardarRepeticion(r)} className="text-center">Guardar</BotonOpcion>
        <BotonOpcion onClick={() => setModo(null)} className="text-center">Cancelar</BotonOpcion>
      </div>
    </div>
  );

  // Opciones de una tarea de hoy o de un día futuro
  const panelTarea = (t: Tarea) => {
    const regla = reglaDe(t);
    const repetida = regla?.activa ? regla : undefined;
    if (modo === "mover") {
      return (
        <ElegirDia valor={fechaMover} min={hoy} manana={manana} pasado={sumarDiasStr(hoy, 2)} onCambiar={setFechaMover}
          onGuardar={() => guardarMover(t)} onCancelar={() => setModo(null)} />
      );
    }
    if (modo === "repeticion" && repetida) return panelRepeticion(repetida);
    if (modo === "borrarTodo" && repetida) {
      return (
        <div className="space-y-2">
          <p className="text-sm text-gray-800">¿Borrar «{t.texto}» y que no se repita más? Lo de días anteriores sigue en el historial.</p>
          <div className="grid grid-cols-2 gap-2">
            <BotonOpcion peligro onClick={() => borrarTodo(t, repetida)} className="text-center">Sí, borrar</BotonOpcion>
            <BotonOpcion onClick={() => setModo(null)} className="text-center">Cancelar</BotonOpcion>
          </div>
        </div>
      );
    }
    return (
      <>
        {repetida && (
          <p className="text-sm text-gray-700">🔁 Se repite {describirRepeticion(repetida)}. Si cambias el texto, vale para todos los días.</p>
        )}
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
          {t.completada ? (
            <>
              <BotonOpcion onClick={() => { cerrarOpciones(); toggleCompletar(t.id); }}>↩️ Desmarcar (no se hizo)</BotonOpcion>
              {t.fecha === hoy && (
                <BotonOpcion onClick={() => { cerrarOpciones(); archivar(t.id); }}>👁️ Quitar de la lista de hoy</BotonOpcion>
              )}
            </>
          ) : (
            <>
              <BotonOpcion onClick={() => { cerrarOpciones(); togglePrioridad(t.id); }}>
                {t.prioridad === "alta" ? "⚠️ Quitar «urgente»" : "⚠️ Marcar como urgente"}
              </BotonOpcion>
              <BotonOpcion onClick={() => empezarEdicion(t)}>✏️ Cambiar texto o persona</BotonOpcion>
              {t.fecha > hoy && <BotonOpcion onClick={() => hacerHoy(t)}>📌 Hacerla hoy</BotonOpcion>}
              <BotonOpcion onClick={() => empezarMover(t)}>📅 Pasar a otro día</BotonOpcion>
              {repetida && <BotonOpcion onClick={() => empezarRepeticion(repetida)}>🔁 Cambiar cada cuánto se repite</BotonOpcion>}
              {repetida && <BotonOpcion onClick={() => pararRepeticion(repetida)}>⏹️ Dejar de repetir</BotonOpcion>}
            </>
          )}
          <BotonOpcion peligro onClick={() => {
            cerrarOpciones();
            borrado.borrar(t.id, repetida ? "Quitada la de este día (se sigue repitiendo)" : "Tarea borrada");
          }}>
            🗑️ {repetida ? "Quitar solo la de este día" : "Borrar"}
          </BotonOpcion>
          {repetida && (
            <BotonOpcion peligro onClick={() => setModo("borrarTodo")}>🗑️ Borrar y no repetir más</BotonOpcion>
          )}
          <BotonOpcion onClick={cerrarOpciones}>Cerrar</BotonOpcion>
        </div>
      </>
    );
  };

  // Opciones de la próxima vez de una tarea que se repite (aún no existe como tarea)
  const panelRegla = (r: TareaRepetida) => {
    if (modo === "repeticion") return panelRepeticion(r);
    return (
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
        <BotonOpcion onClick={() => empezarRepeticion(r)}>🔁 Cambiar cada cuánto se repite</BotonOpcion>
        <BotonOpcion onClick={() => pararRepeticion(r)}>⏹️ Dejar de repetir</BotonOpcion>
        <BotonOpcion onClick={cerrarOpciones}>Cerrar</BotonOpcion>
      </div>
    );
  };

  // Campo para cambiar texto y persona (se usa en Hoy y en Próximos días)
  const campoEdicion = (t: Tarea) => (
    <div className="space-y-2">
      <input
        type="text"
        value={textoEdicion}
        onChange={(e) => setTextoEdicion(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") handleEditar(t.id);
          if (e.key === "Escape") setEditandoId(null);
        }}
        onBlur={() => handleEditar(t.id)}
        autoFocus
        aria-label="Texto de la tarea"
        className="w-full px-2 py-1 rounded-lg border border-sage-300 focus:outline-none focus:ring-2 focus:ring-sage-300"
      />
      {miembros.length > 0 && (
        <SelectorAsignacion miembros={miembros} valor={asignacionEdicion} onCambiar={setAsignacionEdicion} />
      )}
    </div>
  );

  const filaProxima = (p: Proxima) => {
    const t = p.tarea;
    const regla = reglaDe(t);
    return (
      <div key={p.clave} className="bg-white rounded-xl border border-beige-200 px-3 py-2">
        <div className="flex items-start gap-3">
          <span className="w-16 flex-shrink-0 pt-0.5 text-xs font-semibold text-sage-700">{fechaProxima(p.fecha, hoy)}</span>
          <div className="flex-1 min-w-0">
            {editandoId === t.id ? campoEdicion(t) : (
              <>
                <p className="text-sm text-gray-800">
                  {t.prioridad === "alta" && <span className="text-xs font-bold text-red-700 mr-1">⚠️ URGENTE</span>}
                  {p.texto}
                </p>
                {(regla?.activa || p.asignadaA) && (
                  <p className="text-xs text-gray-600">
                    {regla?.activa ? `🔁 ${describirRepeticion(regla)}` : ""}
                    {regla?.activa && p.asignadaA ? " · " : ""}
                    {p.asignadaA ? `Para: ${p.asignadaA}` : ""}
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        <div className="flex justify-end -mr-2 -mb-1">
          <BotonOpciones abierto={opcionesDe === p.clave} onClick={() => abrirOpciones(p.clave)} etiqueta={p.texto} />
        </div>
        {opcionesDe === p.clave && (
          <PanelOpciones>{panelTarea(t)}</PanelOpciones>
        )}
      </div>
    );
  };

  return (
    <section>
      <CabeceraPlegable
        emoji="✅"
        titulo="Tareas"
        resumen={resumen}
        tono={tono}
        abierta={abierta}
        onAlternar={onAlternar}
        accion={!abierta ? <BotonAnadir color="sage" onClick={pulsarAnadir} etiqueta="Añadir tarea" /> : undefined}
      />

      {abierta && (<>
      {misAsignadas.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl px-4 py-2.5 mb-3 bg-amber-50 border border-amber-200 text-amber-700 text-sm font-medium">
          <Bell size={16} className="flex-shrink-0" />
          Tienes {misAsignadas.length === 1 ? "1 tarea asignada" : `${misAsignadas.length} tareas asignadas`} a ti
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <input
          ref={campoNueva}
          type="text"
          value={nuevaTarea}
          onChange={(e) => { setNuevaTarea(e.target.value); setErrorNueva(""); setMensaje(""); }}
          onKeyDown={(e) => e.key === "Enter" && handleAgregar()}
          placeholder="Añadir tarea…"
          aria-label="Tarea nueva"
          className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-beige-200 text-gray-800 focus:outline-none focus:ring-2 focus:ring-sage-300"
        />
        {!verExtras && (
          <Button onClick={handleAgregar} tamaño="md" aria-label="Guardar tarea" disabled={guardando}>
            <Plus size={18} />
          </Button>
        )}
      </div>

      {verExtras && (
        <div className="mb-3 space-y-3 rounded-2xl bg-white/70 border border-beige-200 p-3">
          <div>
            <p className="text-xs text-gray-500 mb-1.5">¿Para cuándo?</p>
            <div className="flex gap-2 flex-wrap">
              <Pastilla activa={cuando === "hoy"} onClick={() => setCuando("hoy")}>Hoy</Pastilla>
              <Pastilla activa={cuando === "manana"} onClick={() => setCuando("manana")}>Mañana</Pastilla>
              <Pastilla activa={cuando === "otro"} onClick={() => { setCuando("otro"); if (!fechaOtro) setFechaOtro(sumarDiasStr(hoy, 2)); }}>
                <span className="inline-flex items-center gap-1"><CalendarDays size={15} aria-hidden /> Otro día</span>
              </Pastilla>
            </div>
            {cuando === "otro" && (
              <input
                type="date"
                value={fechaOtro}
                min={hoy}
                onChange={(e) => setFechaOtro(e.target.value)}
                aria-label="Día de la tarea"
                className="mt-2 w-full min-h-[44px] px-3 rounded-xl border border-beige-200 bg-white"
              />
            )}
          </div>
          <div>
            <p className="text-xs text-gray-500 mb-1.5">¿Se repite?</p>
            <SelectorRepeticion
              repite={repite} dias={diasNueva} diaMes={diaMesNueva} conNo
              onRepite={elegirRepite} onDias={setDiasNueva} onDiaMes={setDiaMesNueva}
            />
          </div>
          {miembros.length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-1.5">Asignar a:</p>
              <SelectorAsignacion miembros={miembros} valor={asignacionNueva} onCambiar={setAsignacionNueva} />
            </div>
          )}
          {errorNueva && <p className="text-sm text-red-600">{errorNueva}</p>}
          <Button onClick={handleAgregar} className="w-full" disabled={guardando}>
            <Plus size={18} /> Guardar tarea
          </Button>
        </div>
      )}

      {mensaje && (
        <p role="status" className="mb-3 rounded-xl bg-sage-100 text-sage-800 text-sm px-3 py-2">{mensaje}</p>
      )}

      {visibles.length === 0 ? (
        <Card>
          <p className="text-gray-500 font-medium mb-3">Ejemplos de tareas:</p>
          <ul className="space-y-1.5 text-sm text-gray-400">
            <li>💊 Recoger receta en el médico</li>
            <li>🛒 Comprar pañales y toallitas</li>
            <li>📞 Llamar a la seguridad social</li>
            <li>🧺 Lavar ropa de cama</li>
            <li>🗓️ Cambiar el pastillero cada domingo</li>
            <li>💈 Llevar a la peluquería</li>
            <li>📋 Renovar tarjeta sanitaria</li>
          </ul>
          <p className="text-gray-400 text-xs mt-3 text-center">Escríbela arriba y pulsa el botón + para guardarla. Puedes dejarla para otro día o hacer que se repita.</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {[...pendientes, ...completadas].map((tarea) => {
            const esUrgente = tarea.prioridad === "alta";
            const regla = reglaDe(tarea);
            return (
              <Card
                key={tarea.id}
                className={cn(
                  // «Opciones» en una segunda línea bajo el texto: en móvil, a su lado el texto quedaba muy estrecho
                  "grid grid-cols-[auto_1fr] items-center gap-x-3",
                  tarea.completada && "opacity-70",
                  esUrgente && !tarea.completada && "border-red-300 bg-red-50/30"
                )}
              >
                <button
                  onClick={() => toggleCompletar(tarea.id)}
                  aria-label={tarea.completada ? `Desmarcar: ${tarea.texto}` : `Marcar como hecha: ${tarea.texto}`}
                  className={cn(
                    "w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-all",
                    tarea.completada
                      ? "bg-sage-500 border-sage-500 text-white"
                      : "border-sage-300 hover:border-sage-500"
                  )}
                >
                  {tarea.completada && <Check size={16} strokeWidth={3} />}
                </button>

                <div className="flex-1 min-w-0">
                  {editandoId === tarea.id ? campoEdicion(tarea) : (
                    <>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {esUrgente && !tarea.completada && (
                          <span className="text-[10px] font-bold text-red-600 bg-red-100 px-1.5 py-0.5 rounded-full uppercase tracking-wide flex-shrink-0">
                            Urgente
                          </span>
                        )}
                        <p className={cn("text-gray-800", tarea.completada && "line-through")}>
                          {tarea.texto}
                        </p>
                        {!tarea.completada && tarea.asignadaA && (
                          <span className={cn(
                            "text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wide flex-shrink-0",
                            tarea.asignadaA === miNombre ? "text-sky-700 bg-sky-100" : "text-gray-500 bg-gray-100"
                          )}>
                            Para: {tarea.asignadaA}
                          </span>
                        )}
                      </div>
                      {regla?.activa && (
                        <p className="text-xs text-gray-600 mt-0.5">🔁 {describirRepeticion(regla)}</p>
                      )}
                      {tarea.creadaPor && tarea.creadaPor !== miNombre && (
                        <p className="text-xs text-gray-500 mt-0.5">Pedido por {tarea.creadaPor}</p>
                      )}
                      {tarea.completada && tarea.completadaPor && (
                        <p className="text-xs text-sage-600 mt-0.5">✓ {tarea.completadaPor}</p>
                      )}
                    </>
                  )}
                </div>

                <div className="col-start-2 flex -ml-3 -mb-2">
                  <BotonOpciones abierto={opcionesDe === tarea.id} onClick={() => abrirOpciones(tarea.id)} etiqueta={tarea.texto} />
                </div>
                {opcionesDe === tarea.id && (
                  <div className="col-span-2">
                    <PanelOpciones>{panelTarea(tarea)}</PanelOpciones>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ── Próximos días: tareas para otro día y la próxima vez de las que se repiten ── */}
      {proximasVisibles.length > 0 && (
        <div className="mt-4 rounded-2xl border border-sage-200 bg-white/60 p-3">
          <button
            onClick={() => setVerProximas((v) => !v)}
            aria-expanded={verProximas}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 text-sm font-semibold text-sage-800"
          >
            <span className="flex items-center gap-2"><CalendarDays size={16} aria-hidden /> Próximos días ({proximasVisibles.length})</span>
            <ChevronDown size={18} className={cn("transition-transform", verProximas && "rotate-180")} aria-hidden />
          </button>
          {verProximas && (
            <div className="space-y-2 mt-1">
              {proximasVisibles.map(filaProxima)}
              {masAdelante > 0 && <p className="text-xs text-gray-600 px-1">Y {masAdelante} más adelante (se verán cuando falte menos de un mes).</p>}
            </div>
          )}
        </div>
      )}

      {/* ── Todas las tareas que se repiten, para cambiarlas o dejar de repetirlas ── */}
      {reglasActivas.length > 0 && (
        <div className="mt-4 rounded-2xl border border-sage-200 bg-white/60 p-3">
          <button
            onClick={() => setVerRepetidas((v) => !v)}
            aria-expanded={verRepetidas}
            className="w-full min-h-[44px] flex items-center justify-between gap-2 text-sm font-semibold text-sage-800"
          >
            <span>🔁 Se repiten ({reglasActivas.length})</span>
            <ChevronDown size={18} className={cn("transition-transform", verRepetidas && "rotate-180")} aria-hidden />
          </button>
          {verRepetidas && (
            <div className="space-y-2 mt-1">
              {reglasActivas.map(({ regla, proxima }) => (
                <div key={regla.id} className="bg-white rounded-xl border border-beige-200 px-3 py-2">
                  <p className="text-sm text-gray-800 font-medium">{regla.texto}</p>
                  <p className="text-xs text-gray-600">
                    {describirRepeticion(regla)}
                    {proxima ? ` · próxima vez: ${fechaProxima(proxima, hoy).toLowerCase()}` : ""}
                    {regla.asignadaA ? ` · Para: ${regla.asignadaA}` : ""}
                  </p>
                  <div className="flex justify-end -mr-2 -mb-1">
                    <BotonOpciones abierto={opcionesDe === `r_${regla.id}`} onClick={() => abrirOpciones(`r_${regla.id}`)} etiqueta={regla.texto} />
                  </div>
                  {opcionesDe === `r_${regla.id}` && <PanelOpciones>{panelRegla(regla)}</PanelOpciones>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Tareas de días anteriores que nadie hizo: siguen pendientes hasta hacerlas o descartarlas ── */}
      {pendientesAnteriores.length > 0 && (
        <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/60 p-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-800 mb-1">
            <Clock size={16} />
            Pendientes de días anteriores ({pendientesAnteriores.length})
          </p>
          <p className="text-xs text-amber-700/80 mb-3">
            Márcalas como hechas, o pulsa «Ya no hace falta» (se quedan en el historial).
          </p>
          <div className="space-y-2">
            {(verTodasPendientes ? pendientesAnteriores : pendientesAnteriores.slice(0, MAX_PENDIENTES_VISIBLES)).map((tarea) => (
              <div key={tarea.id} className="flex items-center gap-2 bg-white rounded-xl border border-beige-200 pl-1 pr-2">
                <button
                  onClick={() => toggleCompletar(tarea.id)}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center flex-shrink-0"
                  aria-label={`Marcar como hecha: ${tarea.texto}`}
                >
                  <span className="w-6 h-6 rounded-full border-2 border-sage-300 hover:bg-sage-100 transition-colors" />
                </button>
                <div className="flex-1 min-w-0 py-2">
                  <p className="text-gray-800 text-sm font-medium">{tarea.texto}</p>
                  <p className="text-xs text-gray-500">
                    {etiquetaDiaPasado(tarea.fecha)}
                    {tarea.asignadaA ? ` · Para: ${tarea.asignadaA}` : ""}
                  </p>
                </div>
                <button
                  onClick={() => descartar(tarea.id)}
                  className="min-h-[44px] px-2 text-sm text-gray-600 hover:text-gray-800 flex-shrink-0"
                >
                  Ya no hace falta
                </button>
              </div>
            ))}
          </div>
          {pendientesAnteriores.length > MAX_PENDIENTES_VISIBLES && (
            <button
              onClick={() => setVerTodasPendientes((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-center gap-1 text-sm text-amber-700 font-medium mt-1"
            >
              {verTodasPendientes ? "Ver menos" : `Ver todas (${pendientesAnteriores.length})`}
              <ChevronDown size={16} className={cn("transition-transform", verTodasPendientes && "rotate-180")} />
            </button>
          )}
        </div>
      )}
      </>)}
      <AvisoDeshacer texto={borrado.aviso} onDeshacer={borrado.deshacer} />
    </section>
  );
}
