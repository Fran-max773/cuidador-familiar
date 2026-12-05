"use client";
import { useLocalStorage } from "./useLocalStorage";
import type { CheckinBienestar } from "@/types";
import { fechaLocal } from "@/lib/utils";

function calcularNivel(total: number): CheckinBienestar["nivel"] {
  if (total <= 10) return "bajo";
  if (total <= 16) return "moderado";
  return "alto";
}

export function useBienestar() {
  const [checkins, setCheckins] = useLocalStorage<CheckinBienestar[]>(
    "cf_bienestar",
    []
  );

  const hoy = fechaLocal(); // hora local, no UTC
  const checkinHoy = checkins.find((c) => c.fecha === hoy);

  const guardarCheckin = (respuestas: {
    comoTeEncuentras: number;
    hasDormidoBien: number;
    tesSientesAgotado: number;
    hasTenidoTiempoParaTi: number;
  }) => {
    // Preguntas positivas: valor alto = bien = poca carga → se invierte con (6 - valor)
    // tesSientesAgotado: valor alto = muy agotado = mucha carga → se suma directo
    const total =
      (6 - respuestas.comoTeEncuentras) +
      (6 - respuestas.hasDormidoBien) +
      respuestas.tesSientesAgotado +
      (6 - respuestas.hasTenidoTiempoParaTi);

    const nuevo: CheckinBienestar = {
      id: crypto.randomUUID(),
      fecha: hoy,
      ...respuestas,
      puntuacionTotal: total,
      nivel: calcularNivel(total),
    };

    setCheckins((prev) => {
      const sinHoy = prev.filter((c) => c.fecha !== hoy);
      return [...sinHoy, nuevo];
    });
  };

  const ultimosSieteDias = (() => {
    const dias = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const fecha = fechaLocal(d);
      const checkin = checkins.find((c) => c.fecha === fecha);
      dias.push({
        fecha,
        dia: d.toLocaleDateString("es-ES", { weekday: "short" }),
        puntuacion: checkin?.puntuacionTotal ?? null,
        nivel: checkin?.nivel ?? null,
      });
    }
    return dias;
  })();

  return { checkinHoy, guardarCheckin, ultimosSieteDias };
}
