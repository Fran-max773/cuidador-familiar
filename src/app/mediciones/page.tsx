"use client";
import { useEffect, useState } from "react";
import { Plus, Printer } from "lucide-react";
import { useMediciones } from "@/hooks/useMediciones";
import { useMiembros } from "@/hooks/useMiembros";
import { PestanasPersona } from "@/components/mediciones/PestanasPersona";
import { elegirPersonas, pestanaDe, nombresOtros, claveDe, CLAVE_CUIDADA, CLAVE_YO, type Pestana } from "@/lib/personasMedicion";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/mediciones/Chip";
import { FilaMedicion } from "@/components/mediciones/FilaMedicion";
import { GraficoMedicion } from "@/components/mediciones/GraficoMedicion";
import { ModalMedicion } from "@/components/mediciones/ModalMedicion";
import { TablaMediciones, ResumenMediciones } from "@/components/mediciones/TablaMediciones";
import { ParaElMedico } from "@/components/mediciones/ParaElMedico";
import { ModalRangos } from "@/components/mediciones/ModalRangos";
import { TIPOS_MEDICION, ORDEN_TIPOS } from "@/lib/mediciones";
import { formatearFecha, fechaLocal } from "@/lib/utils";
import { useMedicacionTodas } from "@/hooks/useMedicacionTodas";
import { duenoDe, miNombreEnEsteMovil, paraMio, PARA_CUIDADA, PARA_YO } from "@/lib/paraQuien";
import { calcularTramos, cambiosMedicacion, cambiosEntre, hayComparacion, inicioGrafico, pastillasRepetidas, medicacionDelDia, textoDelDia } from "@/lib/tramosMedicacion";
import { AvisoPasarAMias } from "@/components/mediciones/AvisoPasarAMias";
import { TramosMedicacion } from "@/components/mediciones/TramosMedicacion";
import { SeparadorCambio } from "@/components/mediciones/SeparadorCambio";
import { AvisoRepetidas } from "@/components/mediciones/AvisoRepetidas";
import type { Medicion, PerfilFamiliar, TipoMedicion } from "@/types";

const TODAS = "__todas__";
const PERIODOS: { etiqueta: string; dias: number | null }[] = [
  { etiqueta: "7 días", dias: 7 }, { etiqueta: "1 mes", dias: 30 }, { etiqueta: "3 meses", dias: 90 }, { etiqueta: "Todo", dias: null },
];

function agruparPorFecha(lista: Medicion[]): [string, Medicion[]][] {
  const grupos = new Map<string, Medicion[]>();
  lista.forEach((m) => grupos.set(m.fecha, [...(grupos.get(m.fecha) ?? []), m]));
  return Array.from(grupos.entries());
}

export default function MedicionesPage() {
  const { mediciones, cargado, agregar, editar, eliminar, error, sesion } = useMediciones();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editando, setEditando] = useState<Medicion | null>(null);
  // Pestañas por persona (30-dic-2026): cuidada / yo / otros (y en «otros», a quién)
  const [pestana, setPestana] = useState<Pestana>("cuidada");
  const [otro, setOtro] = useState<string | null>(null);
  const [perfilNombre, setPerfilNombre] = useState("");
  const miembros = useMiembros();
  // Medicación entera, para marcar sus cambios en el gráfico y en la lista (1-ene-2027)
  const { meds: todasMeds, error: errorMeds, terminarEl, pasarA } = useMedicacionTodas();
  const [miNombre, setMiNombre] = useState<string | null>(null);
  useEffect(() => {
    setMiNombre(miNombreEnEsteMovil());
    try { setPerfilNombre((JSON.parse(localStorage.getItem("cf_perfil") ?? "null") as PerfilFamiliar | null)?.nombre?.trim() ?? ""); } catch { /* ignorar */ }
    const p = new URLSearchParams(window.location.search).get("pestana");
    if (p === "yo" || p === "otros") setPestana(p);
  }, []);
  const [tipo, setTipo] = useState<TipoMedicion | typeof TODAS>(TODAS);
  const [pendienteBorrar, setPendienteBorrar] = useState<string | null>(null);
  const [vista, setVista] = useState<"tarjetas" | "tabla">("tarjetas");
  const [periodoIdx, setPeriodoIdx] = useState(3);
  const [rangosAbierto, setRangosAbierto] = useState(false);

  const personas = Array.from(new Set(mediciones.map((m) => m.persona))).filter(Boolean);
  const quien = elegirPersonas(perfilNombre, mediciones, sesion?.miNombre ?? null, miembros);
  const otros = nombresOtros(mediciones, quien);
  // En «Otros» siempre hay una persona elegida (la primera si la elegida ya no tiene mediciones)
  const otroActivo = otro && otros.includes(otro) ? otro : otros[0] ?? null;
  const dePestana = mediciones.filter((m) => pestanaDe(m, quien) === pestana && (pestana !== "otros" || m.persona === otroActivo));
  const clave = (m: Medicion) => claveDe(m, quien);
  // Cifras para los avisos: una por pestaña (la cuidada y «Yo» con clave fija) y una por cada otra persona
  const opcionesRangos = [
    { clave: CLAVE_CUIDADA, etiqueta: quien.familiar },
    { clave: CLAVE_YO, etiqueta: "Yo (tú)" },
    ...otros.map((n) => ({ clave: n, etiqueta: n })),
  ];
  const claveRangosPestana = pestana === "cuidada" ? CLAVE_CUIDADA : pestana === "yo" ? CLAVE_YO : otroActivo ?? undefined;
  // Con este nombre se apunta al pulsar «Añadir» ("" en «Otros» vacío = «Otra persona», que se escribe)
  const personaPestana = pestana === "cuidada" ? quien.familiar : pestana === "yo" ? quien.yo : otroActivo ?? "";
  const tiposConDatos = ORDEN_TIPOS.filter((t) => dePestana.some((m) => m.tipo === t));

  // Si el filtro elegido deja de existir (p. ej. se borró la última medición), volver a "Todas"
  const tipoActivo = tipo !== TODAS && !tiposConDatos.includes(tipo) ? TODAS : tipo;

  const dias = PERIODOS[periodoIdx].dias;
  const desdeFecha = (() => { if (dias == null) return ""; const d = new Date(); d.setDate(d.getDate() - dias + 1); return fechaLocal(d); })();
  const enPeriodo = mediciones.filter((m) => m.fecha >= desdeFecha);
  const enPestana = enPeriodo.filter((m) => dePestana.includes(m));
  const filtradas = enPestana.filter((m) => tipoActivo === TODAS || m.tipo === tipoActivo);
  const nombreGrafico = pestana === "yo" ? "Tú" : personaPestana;

  // Cambios de medicación de la persona de la pestaña («Otros» no tiene medicación en la app)
  const duenoPestana = pestana === "cuidada" ? PARA_CUIDADA : pestana === "yo" ? PARA_YO : null;
  const medsPestana = duenoPestana === null ? [] : todasMeds.filter((m) => duenoDe(m.para, miNombre) === duenoPestana);
  const hoy = fechaLocal();
  const primeraFecha = (l: Medicion[]) => l.reduce((min, m) => (m.fecha < min ? m.fecha : min), hoy);
  const delTipo = tipoActivo === TODAS ? [] : enPestana.filter((m) => m.tipo === tipoActivo);
  const tramos = tipoActivo === TODAS || !medsPestana.length ? [] : calcularTramos(medsPestana, delTipo.filter((m) => m.fecha >= inicioGrafico(delTipo, hoy)), inicioGrafico(delTipo, hoy), hoy);
  const cambiosGrafico = tramos.slice(1).map((t) => t.cambio!);
  const cambiosLista = medsPestana.length && filtradas.length ? cambiosMedicacion(medsPestana, primeraFecha(filtradas), hoy) : [];
  const repetidas = pastillasRepetidas(tramos);
  // Medicación de cada día al lado de cada medición (1-ene-2027, pedido por Fran)
  const delDia = medsPestana.length ? (fecha: string) => textoDelDia(medicacionDelDia(medsPestana, fecha)) : undefined;
  // En «Yo» sin ninguna pastilla propia, pero con pastillas de la persona cuidada: preguntar si alguna es suya
  const medsCuidada = todasMeds.filter((m) => duenoDe(m.para, miNombre) === PARA_CUIDADA);
  const ofrecerPasar = pestana === "yo" && dePestana.length > 0 && medsCuidada.length > 0
    && !todasMeds.some((m) => duenoDe(m.para, miNombre) === PARA_YO);

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-start justify-between gap-3 no-print">
        <p className="text-gray-500 text-base">
          Tensión, azúcar, temperatura… de tu familiar, tuyas o de quien quieras.
        </p>
        <Button tamaño="md" className="flex-shrink-0" onClick={() => { setEditando(null); setModalAbierto(true); }}>
          <Plus size={18} /> Añadir
        </Button>
      </div>

      <PestanasPersona personas={quien} pestana={pestana}
        onPestana={(p) => { setPestana(p); setTipo(TODAS); setPendienteBorrar(null); }}
        otros={otros} otro={otroActivo} onOtro={(n) => { setOtro(n); setTipo(TODAS); }} />

      {error && <p className="text-sm text-red-600">{error}</p>}

      {ofrecerPasar && (
        <AvisoPasarAMias meds={medsCuidada} cuidada={quien.familiar} hoy={hoy} onPasar={(ids) => pasarA(ids, paraMio(miNombre))} />
      )}

      {/* Nivel 2 de los avisos: lo que se repite, para enseñarlo al médico (no depende de los filtros) */}
      <ParaElMedico mediciones={dePestana} personas={quien} pestana={pestana} persona={pestana === "otros" ? otroActivo : null} />

      {cargado && dePestana.length === 0 ? (
        <Card>
          <p className="text-gray-500 text-center font-medium py-1">
            {pestana === "cuidada" ? `Todavía no hay mediciones de ${quien.familiar}.` : pestana === "yo" ? "Todavía no has apuntado mediciones tuyas." : "Todavía no hay mediciones de otras personas."}
          </p>
          <p className="text-gray-500 text-sm text-center mt-1">
            {pestana === "otros"
              ? "Para apuntar las de otro familiar, pulsa «Añadir» y elige «Otra persona». Así no se mezclan con las de tu familiar."
              : pestana === "yo"
              ? "Si tú también te tomas la tensión o el azúcar, apúntalo aquí para enseñárselo a tu médico. Se quedan aparte de las de tu familiar."
              : "Pulsa «Añadir» y apunta la primera. Con el tiempo verás aquí cómo evolucionan."}
          </p>
        </Card>
      ) : dePestana.length > 0 && (
        <>

          <div className="no-print">
            <p className="text-sm font-medium text-gray-600 mb-2">Tipo</p>
            <div className="flex flex-wrap gap-2">
              <Chip activo={tipoActivo === TODAS} onClick={() => setTipo(TODAS)}>Todas</Chip>
              {tiposConDatos.map((t) => (
                <Chip key={t} activo={tipoActivo === t} onClick={() => setTipo(t)}>
                  <span className="mr-1">{TIPOS_MEDICION[t].emoji}</span>{TIPOS_MEDICION[t].corta}
                </Chip>
              ))}
            </div>
          </div>

          <div className="no-print space-y-3">
            <div>
              <p className="text-sm font-medium text-gray-600 mb-2">Período</p>
              <div className="flex flex-wrap gap-2">
                {PERIODOS.map((p, i) => (
                  <Chip key={p.etiqueta} activo={periodoIdx === i} onClick={() => setPeriodoIdx(i)}>{p.etiqueta}</Chip>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-600 mb-2">Cómo verlas</p>
              <div className="flex gap-2">
                <Chip activo={vista === "tarjetas"} onClick={() => setVista("tarjetas")}>Tarjetas</Chip>
                <Chip activo={vista === "tabla"} onClick={() => setVista("tabla")}>Tabla</Chip>
              </div>
            </div>
          </div>

          <div className="hidden print:block">
            <h1 className="text-xl font-bold text-gray-800">Mediciones de salud</h1>
            <p className="text-sm text-gray-500">
              {PERIODOS[periodoIdx].etiqueta === "Todo" ? "Todo el registro" : `Últimos ${PERIODOS[periodoIdx].etiqueta}`}
              {` · ${pestana === "yo" ? quien.yo : personaPestana}`}
              {tipoActivo !== TODAS ? ` · ${TIPOS_MEDICION[tipoActivo].corta}` : ""}
            </p>
          </div>

          <Card className={vista === "tabla" ? "print:hidden" : ""}>
            {tipoActivo === TODAS ? (
              <>
                <p className="text-sm text-gray-400 text-center py-4">
                  Pulsa un tipo (por ejemplo, Tensión) para ver su gráfico.
                </p>
                {cambiosLista.length > 0 && (
                  <p className="text-sm text-sky-900 text-center -mt-2 pb-2">
                    💊 Hay {cambiosLista.length} {cambiosLista.length === 1 ? "cambio" : "cambios"} de medicación en este período: pulsa un tipo para ver las cifras de cada etapa.
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-sm font-medium text-gray-600 mb-2 text-center">
                  {TIPOS_MEDICION[tipoActivo].etiqueta} · {nombreGrafico}
                </p>
                <GraficoMedicion
                  tipo={tipoActivo}
                  mediciones={delTipo}
                  cambios={cambiosGrafico}
                />
              </>
            )}
            {errorMeds && duenoPestana !== null && (
              <p className="text-xs text-gray-500 text-center mt-2">No se ha podido cargar la medicación, así que sus cambios no salen en el gráfico.</p>
            )}
          </Card>

          {tipoActivo !== TODAS && (hayComparacion(tramos) || repetidas.length > 0) && (
            <Card>
              <h2 className="text-base font-semibold text-gray-800 mb-1">{TIPOS_MEDICION[tipoActivo].corta} en cada etapa de la medicación</h2>
              <p className="text-sm text-gray-600 mb-3">Cada vez que {pestana === "yo" ? "empiezas o dejas una pastilla, o cambias su dosis" : "se empieza o se deja una pastilla, o cambia su dosis"}, empieza una etapa nueva.</p>
              <AvisoRepetidas repetidas={repetidas} propias={pestana === "yo"} onTerminar={terminarEl} />
              <TramosMedicacion tramos={tramos} tipo={tipoActivo} hoy={hoy} propias={pestana === "yo"} />
            </Card>
          )}

          {vista === "tabla" ? (
            <div className="space-y-4">
              <TablaMediciones
                mediciones={filtradas}
                cambios={cambiosLista}
                delDia={delDia}
                claveDe={clave}
                onEditar={(m) => { setEditando(m); setModalAbierto(true); }}
                onEliminar={(m) => eliminar(m.id)}
              />
              <div>
                <p className="text-sm font-medium text-gray-600 mb-2">Resumen del período</p>
                <ResumenMediciones mediciones={filtradas} />
              </div>
              <Button variante="secundario" className="w-full no-print" onClick={() => window.print()}>
                <Printer size={18} /> Imprimir / guardar como PDF
              </Button>
            </div>
          ) : (
          <div className="space-y-4">
            {filtradas.length === 0 && <p className="text-gray-400 text-center py-6">No hay mediciones en este período.</p>}
            {agruparPorFecha(filtradas).map(([fecha, lista], i, grupos) => (
              <div key={fecha}>
                {i > 0 && cambiosEntre(cambiosLista, grupos[i - 1][0], fecha).map((c) => (
                  <div key={c.fecha} className="mb-4"><SeparadorCambio cambio={c} /></div>
                ))}
                <p className="text-sm font-medium text-gray-500 first-letter:uppercase mb-2">{formatearFecha(fecha)}</p>
                {delDia && <p className="text-sm text-sky-900 -mt-1 mb-2"><span aria-hidden>💊 </span>Ese día: {delDia(fecha)}</p>}
                <div className="space-y-2">
                  {lista.map((m) => (
                    <div key={m.id}>
                      <FilaMedicion
                        medicion={m}
                        clave={clave(m)}
                        mostrarFecha={false}
                        onEliminar={(id) => setPendienteBorrar(pendienteBorrar === id ? null : id)}
                        onEditar={(med) => { setEditando(med); setModalAbierto(true); }}
                      />
                      {pendienteBorrar === m.id && (
                        <div className="flex items-center justify-end gap-2 mt-1.5">
                          <span className="text-sm text-gray-500">¿Borrar esta medición?</span>
                          <Button variante="secundario" tamaño="sm" className="min-h-[44px]" onClick={() => setPendienteBorrar(null)}>
                            No
                          </Button>
                          <Button variante="peligro" tamaño="sm" className="min-h-[44px]"
                            onClick={() => { eliminar(m.id); setPendienteBorrar(null); }}>
                            Sí, borrar
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          )}
        </>
      )}

      <div className="no-print space-y-2">
        <Button variante="secundario" className="w-full" onClick={() => setRangosAbierto(true)}>
          ⚙️ Cambiar cuándo avisa la app (cifras del médico)
        </Button>
        <p className="text-sm text-gray-700 text-center leading-relaxed">
          Es una ayuda para enseñárselo al médico, no un diagnóstico. Si una cifra te preocupa, llama a tu centro de salud.
        </p>
      </div>

      <ModalRangos
        abierto={rangosAbierto}
        onCerrar={() => setRangosAbierto(false)}
        opciones={opcionesRangos}
        claveInicial={claveRangosPestana}
      />

      <ModalMedicion
        abierto={modalAbierto}
        onCerrar={() => { setModalAbierto(false); setEditando(null); }}
        onGuardar={editando ? (datos) => editar(editando.id, datos) : agregar}
        medicionInicial={editando}
        sesion={sesion}
        personasPrevias={personas}
        tipoInicial={tipoActivo === TODAS ? "tension" : tipoActivo}
        personaInicial={personaPestana}
        esCuidada={pestana === "cuidada"}
        personas={quien}
      />
    </div>
  );
}
