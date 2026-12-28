"use client";
import { useState } from "react";
import { useIncidencias } from "@/hooks/useIncidencias";
import { getSesion } from "@/hooks/useGrupo";
import { useBorradoDiferido } from "@/hooks/useBorradoDiferido";
import { AvisoDeshacer } from "@/components/ui/AvisoDeshacer";
import { Card } from "@/components/ui/Card";
import { BotonAnadir } from "@/components/ui/BotonAnadir";
import { ModalIncidencia } from "@/components/diario/ModalIncidencia";
import { ListaDiario } from "@/components/diario/ListaDiario";
import { CabeceraPlegable, type PropsPlegable } from "@/components/hoy/CabeceraPlegable";
import { TIPOS_INCIDENCIA, etiquetaDiaIncidencia, recuentoIncidencias } from "@/lib/incidencias";
import { sumarDiasStr } from "@/lib/repeticion";
import { fechaLocal } from "@/lib/utils";
import type { Incidencia } from "@/types";

// Diario de incidencias en Hoy (tanda 3, 28-dic-2026): «se ha caído», «noche mala»…
// Plegada enseña la última; abierta, los últimos 7 días. Lo anterior, en el Historial (pestaña Diario).
export function DiarioSection({ abierta, onAlternar }: PropsPlegable) {
  const { incidencias, agregar, editar, eliminar, error } = useIncidencias();
  const miNombre = getSesion()?.miNombre ?? "";
  const [modal, setModal] = useState(false);
  const [editando, setEditando] = useState<Incidencia | null>(null);
  const borrado = useBorradoDiferido(eliminar);

  const visibles = incidencias.filter((i) => i.id !== borrado.idOculto);
  const desde = sumarDiasStr(fechaLocal(), -6);
  const semana = visibles.filter((i) => i.fecha >= desde);

  const ultima = visibles[0];
  let resumen = "Nada apuntado todavía.";
  if (ultima) {
    const cfg = TIPOS_INCIDENCIA[ultima.tipo] ?? TIPOS_INCIDENCIA.otra;
    const quien = ultima.apuntadaPor && ultima.apuntadaPor !== miNombre ? ` (${ultima.apuntadaPor})` : "";
    resumen = `Última: ${cfg.emoji} ${cfg.nombre.toLowerCase()} · ${etiquetaDiaIncidencia(ultima.fecha)}${ultima.hora ? ` ${ultima.hora}` : ""}${quien}`;
  }

  const abrirNueva = () => { setEditando(null); setModal(true); };

  return (
    <section>
      <CabeceraPlegable
        emoji="📝"
        titulo="Diario"
        resumen={resumen}
        abierta={abierta}
        onAlternar={onAlternar}
        accion={<BotonAnadir color="violet" onClick={abrirNueva} etiqueta="Apuntar en el diario" />}
      />

      {error && <p role="alert" className="text-sm text-red-600 mt-2 mb-3">{error}</p>}

      {abierta && (semana.length === 0 ? (
        <Card>
          <p className="text-gray-600 text-center font-medium py-1">Nada apuntado en los últimos 7 días.</p>
          <p className="text-gray-500 text-sm text-center mt-1">
            Apunta aquí las caídas, las noches malas o si no ha comido. Al médico y a quien valora la dependencia les sirve mucho.
          </p>
        </Card>
      ) : (
        <>
          <p className="text-sm text-gray-700 mb-3">Últimos 7 días: {recuentoIncidencias(semana)}.</p>
          <ListaDiario
            incidencias={semana}
            miNombre={miNombre}
            onEditar={(i) => { setEditando(i); setModal(true); }}
            onBorrar={(i) => borrado.borrar(i.id, "Borrado del diario")}
          />
        </>
      ))}

      <ModalIncidencia
        abierto={modal}
        onCerrar={() => { setModal(false); setEditando(null); }}
        onGuardar={(d) => (editando ? editar(editando.id, d) : agregar(d))}
        editando={editando}
      />
      <AvisoDeshacer texto={borrado.aviso} onDeshacer={borrado.deshacer} />
    </section>
  );
}
