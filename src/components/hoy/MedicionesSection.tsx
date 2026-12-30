"use client";
import { useState } from "react";
import { useMediciones } from "@/hooks/useMediciones";
import { Card } from "@/components/ui/Card";
import { BotonAnadir } from "@/components/ui/BotonAnadir";
import { ModalMedicion } from "@/components/mediciones/ModalMedicion";
import { FilaMedicion } from "@/components/mediciones/FilaMedicion";
import { CabeceraPlegable, type PropsPlegable } from "@/components/hoy/CabeceraPlegable";
import { TIPOS_MEDICION, formatearValor } from "@/lib/mediciones";
import { fechaLocal, formatearFechaCorta } from "@/lib/utils";
import { usePersonasMediciones } from "@/hooks/usePersonasMediciones";
import { claveDe } from "@/lib/personasMedicion";

function etiquetaDia(iso: string): string {
  const hoy = new Date();
  if (iso === fechaLocal(hoy)) return "hoy";
  hoy.setDate(hoy.getDate() - 1);
  if (iso === fechaLocal(hoy)) return "ayer";
  return formatearFechaCorta(iso);
}

export function MedicionesSection({ abierta, onAlternar }: PropsPlegable) {
  const { mediciones, agregar, error, sesion } = useMediciones();
  const [modalAbierto, setModalAbierto] = useState(false);
  const personasPrevias = Array.from(new Set(mediciones.map((m) => m.persona))).filter(Boolean);
  const quien = usePersonasMediciones(mediciones);

  // ── Resumen para la tarjeta plegada: la última medición (la lista viene de más reciente a más antigua) ──
  const ultima = mediciones[0];
  let resumen = "Aún no hay mediciones. Toca «Añadir» (+) para apuntar una.";
  if (ultima) {
    const cfg = TIPOS_MEDICION[ultima.tipo];
    // Si se apuntan medidas de varias personas, se dice de quién es
    const quien = personasPrevias.length > 1 && ultima.persona ? ` (${ultima.persona})` : "";
    resumen = `Última: ${cfg.corta.toLowerCase()} ${formatearValor(ultima)} ${cfg.unidad}${quien} · ${etiquetaDia(ultima.fecha)} ${ultima.hora}`;
  }

  return (
    <section>
      <CabeceraPlegable
        emoji="🩺"
        titulo="Mediciones"
        resumen={resumen}
        abierta={abierta}
        onAlternar={onAlternar}
        accion={<BotonAnadir color="rose" onClick={() => setModalAbierto(true)} etiqueta="Añadir medición" />}
      />

      {/* El error se ve también plegada: si no, nadie se enteraría de que no se ha guardado */}
      {error && <p role="alert" className="text-sm text-red-600 mt-2 mb-3">{error}</p>}

      {abierta && (mediciones.length === 0 ? (
        <Card>
          <p className="text-gray-500 text-center font-medium py-1">
            Apunta la tensión, el azúcar, la temperatura…
          </p>
          <p className="text-gray-400 text-sm text-center mt-1">
            De tu familiar, tuyas o de quien quieras. Así podrás enseñarle al médico cómo evolucionan.
          </p>
        </Card>
      ) : (
        <div className="space-y-2">
          {mediciones.slice(0, 4).map((m) => (
            <FilaMedicion key={m.id} medicion={m} clave={claveDe(m, quien)} />
          ))}
        </div>
      ))}

      <ModalMedicion
        abierto={modalAbierto}
        onCerrar={() => setModalAbierto(false)}
        onGuardar={agregar}
        sesion={sesion}
        personasPrevias={personasPrevias}
        personas={quien}
      />
    </section>
  );
}
