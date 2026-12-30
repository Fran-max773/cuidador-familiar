// Copia de seguridad de lo que la app guarda en el dispositivo (localStorage).
// Se descarga como un archivo .json y se puede restaurar en este u otro dispositivo.
// Restaurar NUNCA borra lo que ya hay: añade lo que falte (por id) y suma las tomas de medicación.
import type { Medicacion } from "@/types";

const APP = "cuidador-familiar";
const VERSION = 1;

// Listas de elementos con id → se combinan al restaurar
const LISTAS = {
  medicaciones: "cf_medicaciones",
  tareas: "cf_tareas",
  tareasRepetidas: "cf_tareas_repetidas",
  citas: "cf_citas",
  mediciones: "cf_mediciones",
  incidencias: "cf_incidencias",
  bienestar: "cf_bienestar",
} as const;
// Lista de ids de texto (tareas archivadas en este dispositivo)
const CLAVE_OCULTAS = "cf_tareas_ocultas";
const CLAVE_PERFIL = "cf_perfil";
// Cifras de referencia de las mediciones, por persona (30-dic-2026)
const CLAVE_RANGOS = "cf_rangos_medicion";

type NombreLista = keyof typeof LISTAS;

export interface CopiaSeguridad {
  app: typeof APP;
  version: number;
  fecha: string; // ISO
  datos: {
    perfil: unknown | null;
    rangosMedicion?: Record<string, unknown> | null;
    tareasOcultas: string[];
  } & Record<NombreLista, { id: string }[]>;
}

export interface ResumenCopia {
  medicaciones: number; tareas: number; citas: number; mediciones: number;
  bienestar: number; tienePerfil: boolean;
}

function leerJson(clave: string): unknown {
  try { const v = localStorage.getItem(clave); return v ? JSON.parse(v) : null; } catch { return null; }
}
function leerLista<T>(clave: string): T[] {
  const v = leerJson(clave);
  return Array.isArray(v) ? (v as T[]) : [];
}

export function crearCopia(): CopiaSeguridad {
  const datos = { perfil: leerJson(CLAVE_PERFIL), tareasOcultas: leerLista<string>(CLAVE_OCULTAS), rangosMedicion: leerJson(CLAVE_RANGOS) as Record<string, unknown> | null } as CopiaSeguridad["datos"];
  for (const n of Object.keys(LISTAS) as NombreLista[]) datos[n] = leerLista(LISTAS[n]);
  return { app: APP, version: VERSION, fecha: new Date().toISOString(), datos };
}

export function resumir(c: CopiaSeguridad): ResumenCopia {
  const d = c.datos;
  return {
    medicaciones: d.medicaciones.length, tareas: d.tareas.length, citas: d.citas.length,
    mediciones: d.mediciones.length, bienestar: d.bienestar.length, tienePerfil: !!d.perfil,
  };
}

// Descarga el archivo. Devuelve el resumen de lo guardado.
export function descargarCopia(): ResumenCopia {
  const copia = crearCopia();
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const nombre = `cuidador-familiar-copia-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
  const blob = new Blob([JSON.stringify(copia, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return resumir(copia);
}

// Lee y valida un archivo de copia. Lanza Error con un mensaje para mostrar al usuario.
export function leerCopia(texto: string): CopiaSeguridad {
  let o: unknown;
  try { o = JSON.parse(texto); } catch { throw new Error("El archivo no es una copia de Cuidador Familiar."); }
  const c = o as Partial<CopiaSeguridad> | null;
  if (!c || c.app !== APP || typeof c.version !== "number" || !c.datos || typeof c.datos !== "object") {
    throw new Error("El archivo no es una copia de Cuidador Familiar.");
  }
  if (c.version > VERSION) throw new Error("Esta copia es de una versión más nueva de la app. Actualiza la app e inténtalo de nuevo.");
  const d = c.datos as Record<string, unknown>;
  const rangos = d.rangosMedicion && typeof d.rangosMedicion === "object" && !Array.isArray(d.rangosMedicion) ? d.rangosMedicion as Record<string, unknown> : null;
  const datos = { perfil: d.perfil ?? null, tareasOcultas: Array.isArray(d.tareasOcultas) ? d.tareasOcultas.filter((x) => typeof x === "string") : [], rangosMedicion: rangos } as CopiaSeguridad["datos"];
  for (const n of Object.keys(LISTAS) as NombreLista[]) {
    const lista = d[n];
    // Solo elementos con id de texto: lo demás se ignora
    datos[n] = Array.isArray(lista) ? lista.filter((x) => x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string") : [];
  }
  return { app: APP, version: c.version, fecha: typeof c.fecha === "string" ? c.fecha : "", datos };
}

function combinar(clave: string, entrantes: { id: string }[], unir?: (actual: never, nuevo: never) => unknown) {
  const actuales = leerLista<{ id: string }>(clave);
  const porId = new Map(actuales.map((x) => [x.id, x]));
  for (const e of entrantes) {
    const a = porId.get(e.id);
    porId.set(e.id, a && unir ? (unir(a as never, e as never) as { id: string }) : (a ?? e));
  }
  localStorage.setItem(clave, JSON.stringify(Array.from(porId.values())));
}

// Restaura sin borrar nada: añade lo que falte y suma tomas. El perfil solo se rellena si aquí está vacío.
export function restaurarCopia(c: CopiaSeguridad) {
  const d = c.datos;
  combinar(LISTAS.medicaciones, d.medicaciones, (a: Medicacion, n: Medicacion) => ({
    ...a, completadasEn: Array.from(new Set([...(a.completadasEn ?? []), ...(n.completadasEn ?? [])])),
    tomasInfo: { ...(n.tomasInfo ?? {}), ...(a.tomasInfo ?? {}) },
  }));
  // Tareas: una repetida que ya existe ese día en el dispositivo (con otro id) no se duplica
  const locales = leerLista<{ id: string; serieId?: string; fecha?: string }>(LISTAS.tareas);
  const claves = new Set(locales.filter((t) => t.serieId).map((t) => `${t.serieId}_${t.fecha}`));
  const ids = new Set(locales.map((t) => t.id));
  combinar(LISTAS.tareas, (d.tareas as { id: string; serieId?: string; fecha?: string }[])
    .filter((t) => ids.has(t.id) || !t.serieId || !claves.has(`${t.serieId}_${t.fecha}`)));
  combinar(LISTAS.tareasRepetidas, d.tareasRepetidas);
  combinar(LISTAS.citas, d.citas);
  combinar(LISTAS.mediciones, d.mediciones);
  combinar(LISTAS.incidencias, d.incidencias);
  combinar(LISTAS.bienestar, d.bienestar);

  const ocultas = new Set([...leerLista<string>(CLAVE_OCULTAS), ...d.tareasOcultas]);
  localStorage.setItem(CLAVE_OCULTAS, JSON.stringify(Array.from(ocultas)));

  if (d.perfil && typeof d.perfil === "object") {
    const actual = leerJson(CLAVE_PERFIL) as { nombre?: string } | null;
    if (!actual || !actual.nombre?.trim()) localStorage.setItem(CLAVE_PERFIL, JSON.stringify(d.perfil));
  }

  // Cifras de referencia: solo se añaden las personas que aquí no tienen cifras propias (no se pisa nada)
  if (d.rangosMedicion && typeof d.rangosMedicion === "object") {
    const actuales = (leerJson(CLAVE_RANGOS) ?? {}) as Record<string, unknown>;
    for (const [p, r] of Object.entries(d.rangosMedicion)) if (!(p in actuales) && r && typeof r === "object") actuales[p] = r;
    localStorage.setItem(CLAVE_RANGOS, JSON.stringify(actuales));
    window.dispatchEvent(new Event("cf-rangos-medicion")); // las marcas abiertas usan ya las cifras restauradas
  }
}
