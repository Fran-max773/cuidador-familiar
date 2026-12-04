import { clsx, type ClassValue } from "clsx";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function formatearFecha(iso: string): string {
  const [year, month, day] = iso.split("-");
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(
    "es-ES",
    { weekday: "long", day: "numeric", month: "long" }
  );
}

export function formatearFechaCorta(iso: string): string {
  const [year, month, day] = iso.split("-");
  return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString(
    "es-ES",
    { day: "numeric", month: "short" }
  );
}

export function diasHasta(iso: string): number {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const [year, month, day] = iso.split("-");
  const fecha = new Date(Number(year), Number(month) - 1, Number(day));
  return Math.round((fecha.getTime() - hoy.getTime()) / 86400000);
}

/** "AAAA-MM-DD" en hora local (toISOString() da la fecha UTC: en España, de 0:00 a 1:00/2:00 es el día anterior). */
export function fechaLocal(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
