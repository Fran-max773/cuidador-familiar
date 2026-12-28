// Tareas que se repiten (tanda 3, 28-dic-2026): cálculo de qué días toca una regla.
// Todas las fechas son "AAAA-MM-DD" en hora local (nunca toISOString: en España daría el día anterior).
import type { TareaRepetida } from "@/types";
import { fechaLocal } from "@/lib/utils";

export const DIAS_CORTOS = ["D", "L", "M", "X", "J", "V", "S"];
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const DIAS_ABREV = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// Ventana de búsqueda: un mes largo cubre cualquier regla diaria, semanal o mensual
const MAX_DIAS = 62;

export function aFecha(s: string) {
  const [a, m, d] = s.split("-").map(Number);
  return new Date(a, m - 1, d);
}

export function sumarDiasStr(s: string, n: number) {
  const d = aFecha(s); d.setDate(d.getDate() + n);
  return fechaLocal(d);
}

// ¿Esta regla toca este día?
export function tocaEl(r: Pick<TareaRepetida, "frecuencia" | "diasSemana" | "diaMes" | "desde">, fecha: string) {
  if (fecha < r.desde) return false;
  const d = aFecha(fecha);
  if (r.frecuencia === "dia") return true;
  if (r.frecuencia === "semana") return r.diasSemana.includes(d.getDay());
  // Mensual: el día pedido o, si el mes es más corto (31 en febrero), su último día
  const ultimoDelMes = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return d.getDate() === Math.min(r.diaMes ?? 1, ultimoDelMes);
}

// Último día (hoy incluido) en que tocaba. Solo se crea ese: no se acumulan días perdidos.
export function ultimaQueToca(r: TareaRepetida, hoy: string): string | null {
  for (let i = 0; i <= MAX_DIAS; i++) {
    const f = sumarDiasStr(hoy, -i);
    if (f < r.desde) return null;
    if (tocaEl(r, f)) return f;
  }
  return null;
}

// Próximo día (después de hoy) en que toca
export function proximaQueToca(r: TareaRepetida, hoy: string): string | null {
  for (let i = 1; i <= MAX_DIAS; i++) {
    const f = sumarDiasStr(hoy, i);
    if (tocaEl(r, f)) return f;
  }
  return null;
}

function unirConY(lista: string[]) {
  return lista.length <= 1 ? lista.join("") : `${lista.slice(0, -1).join(", ")} y ${lista[lista.length - 1]}`;
}

// «cada día», «cada domingo», «los lunes y jueves», «el día 28 de cada mes»
export function describirRepeticion(r: Pick<TareaRepetida, "frecuencia" | "diasSemana" | "diaMes">) {
  if (r.frecuencia === "dia") return "cada día";
  if (r.frecuencia === "mes") return `el día ${r.diaMes ?? 1} de cada mes`;
  // Orden de lunes a domingo, como en el calendario español
  const orden = [...r.diasSemana].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (orden.length === 7) return "cada día";
  if (orden.length === 1) return `cada ${DIAS[orden[0]]}`;
  const nombres = orden.map((d) => (d === 0 || d === 6 ? `${DIAS[d]}s` : DIAS[d]));
  return `los ${unirConY(nombres)}`;
}

// «Mañana», «jue 31», «dom 3 ene» (el mes solo si no es el actual)
export function fechaProxima(fecha: string, hoy: string) {
  if (fecha === sumarDiasStr(hoy, 1)) return "Mañana";
  const d = aFecha(fecha);
  const h = aFecha(hoy);
  const mes = d.getMonth() !== h.getMonth() ? ` ${MESES[d.getMonth()]}` : "";
  return `${DIAS_ABREV[d.getDay()]} ${d.getDate()}${mes}`;
}
