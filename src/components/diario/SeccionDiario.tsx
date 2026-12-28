"use client";
import { useState } from "react";
import { useIncidencias } from "@/hooks/useIncidencias";
import { getSesion } from "@/hooks/useGrupo";
import { useBorradoDiferido } from "@/hooks/useBorradoDiferido";
import { AvisoDeshacer } from "@/components/ui/AvisoDeshacer";
import { ModalIncidencia } from "@/components/diario/ModalIncidencia";
import { ListaDiario } from "@/components/diario/ListaDiario";
import { recuentoIncidencias } from "@/lib/incidencias";
import type { Incidencia } from "@/types";

// Pestaña «Diario» del Historial: lo apuntado en el período elegido, con recuento y opciones
export function SeccionDiario({ desde, hasta }: { desde: string; hasta: string }) {
  const { incidencias, editar, eliminar, error } = useIncidencias();
  const miNombre = getSesion()?.miNombre ?? "";
  const [editando, setEditando] = useState<Incidencia | null>(null);
  const borrado = useBorradoDiferido(eliminar);
  const lista = incidencias.filter((i) => i.fecha >= desde && i.fecha <= hasta && i.id !== borrado.idOculto);

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {lista.length === 0 ? (
        <p className="text-gray-500 text-center py-8">No hay nada apuntado en el diario en este período.</p>
      ) : (
        <>
          <p className="text-sm text-gray-700 font-medium">{lista.length} {lista.length === 1 ? "apunte" : "apuntes"}: {recuentoIncidencias(lista)}.</p>
          <ListaDiario incidencias={lista} miNombre={miNombre}
            onEditar={setEditando} onBorrar={(i) => borrado.borrar(i.id, "Borrado del diario")} />
        </>
      )}
      <ModalIncidencia
        abierto={!!editando}
        onCerrar={() => setEditando(null)}
        onGuardar={(d) => (editando ? editar(editando.id, d) : Promise.resolve(false))}
        editando={editando}
      />
      <AvisoDeshacer texto={borrado.aviso} onDeshacer={borrado.deshacer} />
    </div>
  );
}
