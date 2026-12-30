"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Check, Clock, CalendarPlus } from "lucide-react";
import { BotonOpciones, BotonOpcion, PanelOpciones } from "@/components/ui/Opciones";
import { useBorradoDiferido } from "@/hooks/useBorradoDiferido";
import { AvisoDeshacer } from "@/components/ui/AvisoDeshacer";
import { useCitas } from "@/hooks/useCitas";
import { urlGoogleCalendar, descargarIcs } from "@/lib/calendario";
import type { Cita } from "@/types";
import { fechaLocal } from "@/lib/utils";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { BotonAnadir } from "@/components/ui/BotonAnadir";
import { Modal } from "@/components/ui/Modal";
import { cn, formatearFechaCorta, diasHasta } from "@/lib/utils";
import { CabeceraPlegable, useAvisarUrgente, type PropsPlegable, type TonoResumen } from "@/components/hoy/CabeceraPlegable";
import { ElegirPara } from "@/components/hoy/MedicacionSection";
import { getSesion } from "@/hooks/useGrupo";
import { PARA_CUIDADA, PARA_YO, paraMio, miNombreEnEsteMovil, nombreCuidada, etiquetaDueno } from "@/lib/paraQuien";

const DIAS_SEMANA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

// «mañana», «jueves 31» (esta semana) o «jueves 7 ene» (más adelante o en otro mes)
function etiquetaProxima(iso: string): string {
  const dias = diasHasta(iso);
  if (dias === 1) return "mañana";
  const [a, m, d] = iso.split("-").map(Number);
  const fecha = new Date(a, m - 1, d);
  const mismoMes = fecha.getMonth() === new Date().getMonth();
  return `${DIAS_SEMANA[fecha.getDay()]} ${d}${dias <= 6 && mismoMes ? "" : ` ${MESES_CORTOS[m - 1]}`}`;
}

const TIPOS: { valor: Cita["tipo"]; etiqueta: string }[] = [
  { valor: "medico",   etiqueta: "Médico" },
  { valor: "hospital", etiqueta: "Hospital" },
  { valor: "analisis", etiqueta: "Análisis" },
  { valor: "otro",     etiqueta: "Otro" },
];

const COLORES_TIPO: Record<Cita["tipo"], string> = {
  medico:   "bg-blue-100 text-blue-700",
  hospital: "bg-purple-100 text-purple-700",
  analisis: "bg-amber-100 text-amber-700",
  otro:     "bg-gray-100 text-gray-600",
};

export function CitasSection({ abierta, onAlternar, onUrgente }: PropsPlegable) {
  const { citas: todasCitas, agregar, marcarRealizada, editar, eliminar } = useCitas();
  const borrado = useBorradoDiferido(eliminar);
  const citas = todasCitas.filter((c) => c.id !== borrado.idOculto);
  const hoy = fechaLocal();
  const [modalAbierto, setModalAbierto] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [opcionesDe, setOpcionesDe] = useState<string | null>(null);
  const FORM_VACIO: Omit<Cita, "id"> = { tipo: "medico", titulo: "", fecha: "", hora: "10:00", lugar: "", notas: "", para: PARA_CUIDADA };
  const [form, setForm] = useState<Omit<Cita, "id">>(FORM_VACIO);

  // De quién es cada cita (camino B): las propias llevan la etiqueta «Tuya» (en grupo, «De Pepe» en los otros móviles)
  const [perfilNombre, setPerfilNombre] = useState("");
  const [miNombre, setMiNombre] = useState<string | null>(null);
  const [miPara, setMiPara] = useState(PARA_YO);
  useEffect(() => {
    try { setPerfilNombre((JSON.parse(localStorage.getItem("cf_perfil") ?? "null") as { nombre?: string } | null)?.nombre?.trim() ?? ""); } catch { /* sin perfil */ }
    setMiNombre(miNombreEnEsteMovil());
    setMiPara(paraMio(getSesion()?.miNombre));
  }, []);
  const etiqueta = (c: Cita) => etiquetaDueno(c.para, miNombre);
  // « (tuya)», « (de Pepe)»: solo la primera letra en minúscula
  const entreParentesis = (e: string) => e ? ` (${e[0].toLowerCase()}${e.slice(1)})` : "";

  const abrirNueva = () => { setEditandoId(null); setForm(FORM_VACIO); setFaltan(null); setModalAbierto(true); };
  const abrirEdicion = (c: Cita) => {
    setEditandoId(c.id);
    setForm({ tipo: c.tipo, titulo: c.titulo, fecha: c.fecha, hora: c.hora, lugar: c.lugar ?? "", notas: c.notas ?? "", para: c.para ?? PARA_CUIDADA });
    setFaltan(null);
    setModalAbierto(true);
  };

  // Campos obligatorios que faltan al pulsar Guardar (se avisa en vez de no hacer nada)
  const [faltan, setFaltan] = useState<{ titulo: boolean; fecha: boolean } | null>(null);

  const cerrarModal = () => { setModalAbierto(false); setFaltan(null); };

  const handleGuardar = () => {
    const sinTitulo = !form.titulo.trim();
    const sinFecha = !form.fecha;
    if (sinTitulo || sinFecha) { setFaltan({ titulo: sinTitulo, fecha: sinFecha }); return; }
    if (editandoId) editar(editandoId, form);
    else agregar(form);
    setForm(FORM_VACIO);
    setEditandoId(null);
    cerrarModal();
  };

  const mensajeFalta = faltan
    ? faltan.titulo && faltan.fecha ? "Para guardar la cita, escribe una descripción y elige la fecha."
      : faltan.titulo ? "Para guardar la cita, escribe una descripción (por ejemplo: «Revisión con el Dr. García»)."
      : "Para guardar la cita, elige la fecha."
    : "";

  const citasHoy = citas.filter((c) => c.fecha === hoy && !c.realizada);

  // ── Resumen para la tarjeta plegada ──
  useAvisarUrgente(citasHoy.length > 0, onUrgente);
  // La más cercana por fecha y hora (en grupo, al editar o por Realtime la lista puede no venir ordenada)
  const siguiente = citas
    .filter((c) => c.fecha > hoy && !c.realizada)
    .reduce<Cita | undefined>((min, c) => (!min || `${c.fecha}${c.hora}` < `${min.fecha}${min.hora}` ? c : min), undefined);
  const pasadasSinConfirmar = citas.filter((c) => c.fecha < hoy && !c.realizada).length;
  const colaPasadas = pasadasSinConfirmar > 0
    ? ` · ${pasadasSinConfirmar === 1 ? "1 pasada sin confirmar" : `${pasadasSinConfirmar} pasadas sin confirmar`}` : "";
  let resumen: string;
  let tono: TonoResumen = "normal";
  if (citasHoy.length > 0) {
    const c = [...citasHoy].sort((a, b) => a.hora.localeCompare(b.hora))[0];
    resumen = `HOY ${c.hora} · ${c.titulo}${entreParentesis(etiqueta(c))}${citasHoy.length > 1 ? ` (y ${citasHoy.length - 1} más)` : ""}`;
    tono = "aviso";
  } else if (siguiente) {
    resumen = `Próxima: ${etiquetaProxima(siguiente.fecha)}, ${siguiente.hora} · ${siguiente.titulo}${entreParentesis(etiqueta(siguiente))}${colaPasadas}`;
  } else {
    resumen = `Sin citas próximas${colaPasadas}`;
  }

  return (
    <section>
      <CabeceraPlegable
        emoji="🗓️"
        titulo="Citas"
        resumen={resumen}
        tono={tono}
        abierta={abierta}
        onAlternar={onAlternar}
        accion={<BotonAnadir color="amber" onClick={abrirNueva} etiqueta="Añadir cita" />}
      />

      {abierta && (<>
      {citasHoy.length > 0 && (
        <div className="mb-3 bg-amber-50 border border-amber-300 rounded-2xl px-4 py-3 flex items-start gap-3">
          <span className="text-2xl flex-shrink-0">🗓️</span>
          <div>
            <p className="font-bold text-amber-800 text-sm uppercase tracking-wide mb-1">
              ¡Cita hoy!
            </p>
            {citasHoy.map((c) => (
              <div key={c.id}>
                <p className="font-semibold text-gray-800 text-base">{c.titulo}{entreParentesis(etiqueta(c))}</p>
                <p className="text-sm text-gray-600">
                  {c.hora}{c.lugar ? ` · ${c.lugar}` : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {citas.some((c) => c.fecha < hoy && !c.realizada) && (
        <p className="text-sm text-gray-400 mb-3 text-center">
          Tienes citas pasadas sin confirmar — pulsa el círculo para marcarlas como realizadas
        </p>
      )}

      {citas.length === 0 ? (
        <Card>
          <p className="text-gray-500 text-center font-medium py-1">
            Anota las citas con fecha y hora fija.
          </p>
          <p className="text-gray-400 text-sm text-center mt-1">
            Ej: Neurólogo · Análisis de sangre · Fisioterapia
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {citas.slice(0, 8).map((cita) => {
            const dias = diasHasta(cita.fecha);
            const pasada = cita.fecha <= hoy;
            return (
              <Card
                key={cita.id}
                className={cn(
                  "flex flex-wrap items-center gap-3",
                  pasada && !cita.realizada && "border-amber-200 bg-amber-50/40",
                  cita.realizada && "opacity-60"
                )}
              >
                {/* Círculo check — igual que en Medicación */}
                <button
                  onClick={() => pasada && marcarRealizada(cita.id, !cita.realizada)}
                  className={cn(
                    "w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-all",
                    cita.realizada
                      ? "bg-sage-500 border-sage-500 text-white"
                      : pasada
                        ? "border-amber-400 hover:border-amber-500"
                        : "border-gray-200 cursor-default"
                  )}
                  aria-label={cita.realizada ? "Desmarcar como realizada" : "Marcar como realizada"}
                >
                  {cita.realizada && <Check size={16} strokeWidth={3} />}
                </button>

                {/* Fecha */}
                <div className="flex-shrink-0 text-center w-10">
                  <p className={cn(
                    "text-xl font-bold leading-none",
                    cita.realizada ? "text-gray-400" : pasada ? "text-amber-500" : "text-sage-600"
                  )}>
                    {cita.fecha.split("-")[2]}
                  </p>
                  <p className="text-[10px] text-gray-400 uppercase">
                    {formatearFechaCorta(cita.fecha).split(" ")[1]}
                  </p>
                </div>

                {/* Contenido */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                    {etiqueta(cita) && (
                      <span className="text-xs px-2 py-0.5 rounded-full font-semibold bg-sky-100 text-sky-800">{etiqueta(cita)}</span>
                    )}
                    <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", COLORES_TIPO[cita.tipo])}>
                      {TIPOS.find((t) => t.valor === cita.tipo)?.etiqueta}
                    </span>
                    {!cita.realizada && dias === 0 && (
                      <span className="text-xs text-sage-600 font-medium flex items-center gap-1">
                        <Clock size={10} />Hoy
                      </span>
                    )}
                    {!cita.realizada && dias === 1 && (
                      <span className="text-xs text-amber-600 font-medium">Mañana</span>
                    )}
                    {!cita.realizada && dias > 1 && (
                      <span className="text-xs text-gray-400">En {dias} días</span>
                    )}
                    {!cita.realizada && pasada && (
                      <span className="text-xs text-amber-600 font-medium">Pendiente</span>
                    )}
                  </div>
                  <p className={cn("font-medium text-gray-800", cita.realizada && "line-through text-gray-400")}>
                    {cita.titulo}
                  </p>
                  <p className="text-sm text-gray-500">
                    {cita.hora}
                    {cita.lugar && (
                      <span className="inline-flex items-center gap-0.5 ml-1">
                        <MapPin size={11} />{cita.lugar}
                      </span>
                    )}
                  </p>
                </div>

                {cita.notas && (
                  <p className="basis-full text-xs text-gray-500 italic pl-[5.5rem] -mt-2">{cita.notas}</p>
                )}

                {/* «⋯ Opciones» con las acciones escritas (antes, lápiz y papelera sin texto) */}
                <div className="basis-full flex justify-end -my-2 -mr-2">
                  <BotonOpciones abierto={opcionesDe === cita.id} onClick={() => setOpcionesDe((a) => a === cita.id ? null : cita.id)} etiqueta={cita.titulo} />
                </div>
                {opcionesDe === cita.id && (
                  <PanelOpciones className="basis-full mt-0">
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
                      {pasada && (
                        <BotonOpcion onClick={() => { setOpcionesDe(null); marcarRealizada(cita.id, !cita.realizada); }}>
                          {cita.realizada ? "↩️ Desmarcar (no se hizo)" : "✓ Marcar como realizada"}
                        </BotonOpcion>
                      )}
                      <BotonOpcion onClick={() => { setOpcionesDe(null); abrirEdicion(cita); }}>✏️ Cambiar la cita</BotonOpcion>
                      <BotonOpcion peligro onClick={() => { setOpcionesDe(null); borrado.borrar(cita.id, "Cita borrada"); }}>🗑️ Borrar</BotonOpcion>
                      <BotonOpcion onClick={() => setOpcionesDe(null)}>Cerrar</BotonOpcion>
                    </div>
                  </PanelOpciones>
                )}

                {/* Informe para llevar a esta cita */}
                {!cita.realizada && cita.fecha >= hoy && (
                  <Link
                    href={`/informe?cita=${cita.id}`}
                    className="basis-full flex items-center justify-center gap-2 min-h-[48px] rounded-xl border border-sky-200 bg-white text-sky-700 text-sm font-medium"
                  >
                    📄 Preparar informe para esta cita
                  </Link>
                )}

                {/* Pasar al calendario (solo citas que aún no han pasado): fila propia, botones grandes y separados */}
                {!cita.realizada && cita.fecha >= hoy && (
                  <div className="basis-full grid grid-cols-2 gap-3 pt-1">
                    <a
                      href={urlGoogleCalendar(cita)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-center gap-2 min-h-[48px] rounded-xl border border-sky-200 bg-sky-50 text-sky-700 text-sm font-medium active:scale-95 transition-transform"
                    >
                      <CalendarPlus size={18} /> Google Calendar
                    </a>
                    <button
                      onClick={() => descargarIcs(cita)}
                      className="flex items-center justify-center min-h-[48px] rounded-xl border border-beige-200 bg-white text-gray-600 text-sm font-medium active:scale-95 transition-transform"
                    >
                      Otro calendario
                    </button>
                  </div>
                )}
              </Card>
            );
          })}
          {citas.some((c) => !c.realizada && c.fecha >= hoy) && (
            <p className="text-sm text-gray-500 text-center px-2 pt-1 leading-relaxed">
              «Otro calendario» incluye avisos 1 día y 2 horas antes. Con Google Calendar, los avisos son los que tengas
              configurados en tu calendario.
            </p>
          )}
        </div>
      )}
      </>)}

      <AvisoDeshacer texto={borrado.aviso} onDeshacer={borrado.deshacer} />

      <Modal abierto={modalAbierto} onCerrar={cerrarModal} titulo={editandoId ? "Editar cita" : "Añadir cita"}>
        <div className="space-y-4">
          <ElegirPara
            para={form.para ?? PARA_CUIDADA} onPara={(p) => setForm((f) => ({ ...f, para: p }))}
            cuidada={nombreCuidada(perfilNombre)} miPara={miPara} miNombre={miNombre}
            texto="Sale con la etiqueta «Tuya» y en tu informe, no en el de la persona que cuidas."
            textoGrupo="La familia del grupo también la ve."
            original={editandoId ? (citas.find((c) => c.id === editandoId)?.para ?? PARA_CUIDADA) : undefined}
          />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Tipo</label>
            <div className="grid grid-cols-4 gap-2">
              {TIPOS.map(({ valor, etiqueta }) => (
                <button
                  key={valor}
                  onClick={() => setForm((f) => ({ ...f, tipo: valor }))}
                  className={`py-2 rounded-xl text-sm font-medium transition-all border ${
                    form.tipo === valor
                      ? "bg-sage-500 text-white border-sage-500"
                      : "border-beige-200 text-gray-600 hover:bg-beige-100"
                  }`}
                >
                  {etiqueta}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Descripción</label>
            <input
              type="text"
              value={form.titulo}
              onChange={(e) => { setForm((f) => ({ ...f, titulo: e.target.value })); setFaltan((x) => x && { ...x, titulo: false }); }}
              placeholder="Ej: Revisión con el Dr. García"
              aria-invalid={faltan?.titulo || undefined}
              className={cn(
                "w-full px-4 py-3 rounded-xl border focus:outline-none focus:ring-2 focus:ring-sage-300",
                faltan?.titulo ? "border-red-400 bg-red-50" : "border-beige-200"
              )}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Fecha</label>
              <input
                type="date"
                value={form.fecha}
                onChange={(e) => { setForm((f) => ({ ...f, fecha: e.target.value })); setFaltan((x) => x && { ...x, fecha: false }); }}
                aria-invalid={faltan?.fecha || undefined}
                className={cn(
                  "w-full px-4 py-3 rounded-xl border focus:outline-none focus:ring-2 focus:ring-sage-300",
                  faltan?.fecha ? "border-red-400 bg-red-50" : "border-beige-200"
                )}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Hora</label>
              <input
                type="time"
                value={form.hora}
                onChange={(e) => setForm((f) => ({ ...f, hora: e.target.value }))}
                className="w-full px-4 py-3 rounded-xl border border-beige-200 focus:outline-none focus:ring-2 focus:ring-sage-300"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Lugar (opcional)</label>
            <input
              type="text"
              value={form.lugar}
              onChange={(e) => setForm((f) => ({ ...f, lugar: e.target.value }))}
              placeholder="Ej: Centro de Salud Norte"
              className="w-full px-4 py-3 rounded-xl border border-beige-200 focus:outline-none focus:ring-2 focus:ring-sage-300"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Notas (opcional)</label>
            <input
              type="text"
              value={form.notas}
              onChange={(e) => setForm((f) => ({ ...f, notas: e.target.value }))}
              placeholder="Ej: Ir en ayunas · Llevar los informes"
              className="w-full px-4 py-3 rounded-xl border border-beige-200 focus:outline-none focus:ring-2 focus:ring-sage-300"
            />
          </div>
          {mensajeFalta && (faltan?.titulo || faltan?.fecha) && (
            <p role="alert" className="text-sm font-medium text-red-600 bg-red-50 border border-red-200 rounded-xl py-2 pl-3 pr-16">
              {mensajeFalta}
            </p>
          )}
          <div className="flex gap-3 pt-2">
            <Button variante="secundario" className="flex-1" onClick={cerrarModal}>
              Cancelar
            </Button>
            <Button className="flex-1" onClick={handleGuardar}>
              Guardar
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
