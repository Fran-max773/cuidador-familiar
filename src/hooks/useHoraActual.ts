"use client";
import { useEffect, useState } from "react";

// Hora local "HH:MM" que se actualiza cada minuto. Empieza vacía (se calcula en el navegador,
// no al compilar) para evitar errores de hidratación.
export function useHoraActual(): string {
  const [hora, setHora] = useState("");
  useEffect(() => {
    const calcular = () => {
      const d = new Date();
      setHora(`${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`);
    };
    calcular();
    const t = setInterval(calcular, 60_000);
    return () => clearInterval(t);
  }, []);
  return hora;
}

export function aMinutos(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
}
