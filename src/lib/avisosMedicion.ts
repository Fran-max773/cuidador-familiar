// Avisos suaves en las mediciones (tanda 1, 30-dic-2026, pedido por Fran).
// Solo tensión, azúcar y saturación. Son ORIENTATIVOS: la app no diagnostica ni habla de medicación.
// Fuentes de las cifras generales (adultos, medida en casa):
//  - Tensión alta en casa 135/85: guía ESH 2023 (equivale a 140/90 en consulta).
//  - Tensión baja 90/60: NHLBI y MedlinePlus.
//  - Tensión muy alta 180/110: guía ESC 2024 (emergencia si además hay síntomas).
//  - Azúcar bajo <70 y muy bajo <54: SEEN 2020 y ADA. Regla del 15 (15 g y medir a los 15 min): ADA y CDC.
//  - Azúcar alto >180 / >130 antes de comer: objetivos ADA. Muy alto ≥300: CDC (urgencias si no se localiza al médico).
//  - Saturación 93-94 % → llamar al médico; ≤92 % → urgencias tras repetir: NHS (Oximetry @home).
// Las cifras de nivel 1 las puede cambiar el cuidador (las que le dé su médico). Las de nivel 3 son fijas,
// salvo la saturación muy baja, que se puede bajar hasta 85 % (EPOC), nunca quitar.
import type { Medicion, TipoMedicion } from "@/types";
import { sumarDiasStr } from "@/lib/repeticion";

export interface RangosPersona {
  tensionAltaMax: number; tensionAltaMin: number;   // «algo alta» desde (máx ≥ X o mín ≥ Y)
  tensionBajaMax: number; tensionBajaMin: number;   // «algo baja» por debajo de (máx < X o mín < Y)
  glucosaBaja: number;                              // «algo bajo» por debajo de
  glucosaAlta: number;                              // «algo alto» por encima de (cualquier momento)
  glucosaAltaAyunas: number;                        // «algo alto» por encima de, en ayunas o antes de comer
  saturacionBaja: number;                           // «algo baja» por debajo de
  saturacionMuyBaja: number;                        // «baja» (atención hoy) desde este valor hacia abajo
}

export const RANGOS_GENERALES: RangosPersona = {
  tensionAltaMax: 135, tensionAltaMin: 85,
  tensionBajaMax: 90, tensionBajaMin: 60,
  glucosaBaja: 70, glucosaAlta: 180, glucosaAltaAyunas: 130,
  saturacionBaja: 95, saturacionMuyBaja: 92,
};

// Fijas (no se pueden cambiar): lo que pide actuar hoy
export const TENSION_MUY_ALTA_MAX = 180;
export const TENSION_MUY_ALTA_MIN = 110;
export const GLUCOSA_MUY_BAJA = 54;
export const GLUCOSA_MUY_ALTA = 300;
export const SATURACION_MUY_BAJA_TOPE = 85; // el cuidador puede bajarla hasta aquí, no más

// Límites de lo que se deja escribir en «Valores de referencia» (para no dejar un aviso absurdo)
export const LIMITES_RANGOS: Record<keyof RangosPersona, [number, number]> = {
  tensionAltaMax: [120, 179], tensionAltaMin: [70, 109],
  tensionBajaMax: [70, 119], tensionBajaMin: [40, 79],
  glucosaBaja: [54, 120], glucosaAlta: [120, 299], glucosaAltaAyunas: [90, 250],
  saturacionBaja: [86, 98], saturacionMuyBaja: [SATURACION_MUY_BAJA_TOPE, 92],
};

export const TIPOS_CON_AVISO: TipoMedicion[] = ["tension", "glucosa", "saturacion"];

export type ConjuntoRangos = Record<string, Partial<RangosPersona>>; // por persona
export const CLAVE_RANGOS = "cf_rangos_medicion";

// Solo se aceptan cifras dentro de los límites (una copia de seguridad rara no puede dejar sin avisos)
export function rangosDe(todos: ConjuntoRangos | null | undefined, persona: string): RangosPersona {
  const r = { ...RANGOS_GENERALES };
  const propios = todos?.[persona];
  if (propios && typeof propios === "object") {
    for (const c of Object.keys(RANGOS_GENERALES) as (keyof RangosPersona)[]) {
      const v = Number(propios[c]);
      const [min, max] = LIMITES_RANGOS[c];
      if (propios[c] != null && Number.isFinite(v) && v >= min && v <= max) r[c] = v;
    }
  }
  return r;
}

export function tieneRangosPropios(todos: ConjuntoRangos | null | undefined, persona: string): boolean {
  const p = todos?.[persona];
  return !!p && Object.keys(p).some((k) => p[k as keyof RangosPersona] !== RANGOS_GENERALES[k as keyof RangosPersona]);
}

export type Sentido = "alto" | "bajo";
export interface Aviso {
  nivel: 1 | 3;
  sentido: Sentido;
  marca: string;      // para la fila: «↑ algo alta»
  titulo: string;     // primera línea del aviso al guardar
  texto: string[];    // párrafos
  repetir: boolean;   // ofrecer «Repetir la toma»
  sos: boolean;       // ofrecer «Ver SOS»
}

const contiene = (notas: string | undefined, ...palabras: string[]) => {
  const n = (notas ?? "").toLowerCase();
  return palabras.some((p) => n.includes(p.toLowerCase()));
};

type DatosMedicion = Pick<Medicion, "tipo" | "valor" | "valor2" | "notas">;

// tu = la toma es del propio cuidador (pestaña «Yo»): los textos le hablan de tú (revisión de uso 30-dic:
// «dale azúcar» confundía si la toma era suya). En los avisos fuertes, el 112 va ANTES que «repítela».
export function evaluarMedicion(m: DatosMedicion, r: RangosPersona, tu = false): Aviso | null {
  const v = Number(m.valor);
  if (!Number.isFinite(v)) return null;
  const T = (deTu: string, deEl: string) => (tu ? deTu : deEl);

  if (m.tipo === "tension") {
    const v2 = m.valor2 != null ? Number(m.valor2) : null;
    if (v >= TENSION_MUY_ALTA_MAX || (v2 != null && v2 >= TENSION_MUY_ALTA_MIN)) {
      return {
        nivel: 3, sentido: "alto", marca: "↑ muy alta", repetir: true, sos: true,
        titulo: `Esta tensión es muy alta (${TENSION_MUY_ALTA_MAX}/${TENSION_MUY_ALTA_MIN} o más).`,
        texto: [
          T("Si te duele el pecho, te falta el aire, te notas confuso, ves mal, te cuesta hablar o no mueves bien un lado del cuerpo: llama ya al 112 (o pide a alguien que llame).",
            "Si tiene dolor en el pecho, le falta el aire, está confuso, ve mal, le cuesta hablar o no mueve bien un lado del cuerpo: llama ya al 112."),
          T("Si no tienes nada de eso, repítela en 5 minutos, sentado y tranquilo.", "Si no tiene nada de eso, repítela en 5 minutos, sentado y tranquilo."),
          T("Si te encuentras bien y vuelve a salir así de alta, llama hoy a tu centro de salud.", "Si se encuentra bien y vuelve a salir así de alta, llama hoy a su centro de salud."),
        ],
      };
    }
    if (v >= r.tensionAltaMax || (v2 != null && v2 >= r.tensionAltaMin)) {
      const minimaBaja = v2 != null && v2 < r.tensionBajaMin;
      return {
        nivel: 1, sentido: "alto", marca: "↑ algo alta", repetir: true, sos: false,
        titulo: `Esta tensión está algo más alta de lo habitual (${r.tensionAltaMax}/${r.tensionAltaMin} o más).`,
        texto: [
          "Es frecuente por nervios, por haber hablado, caminado o tomado café. Si puedes, repítela dentro de 5 minutos, sentado, tranquilo y con el brazo apoyado.",
          ...(minimaBaja ? [`Además, la mínima (${v2}) está baja (menos de ${r.tensionBajaMin}).`] : []),
          T("Si se repite estos días, enséñaselo a tu médico o enfermera.", "Si se repite estos días, enséñaselo a su médico o enfermera."),
        ],
      };
    }
    if (v < r.tensionBajaMax || (v2 != null && v2 < r.tensionBajaMin)) {
      return {
        nivel: 1, sentido: "bajo", marca: "↓ algo baja", repetir: true, sos: false,
        titulo: `Esta tensión está algo baja (menos de ${r.tensionBajaMax}/${r.tensionBajaMin}).`,
        texto: [
          "En algunas personas es lo normal.",
          T("Si hoy te mareas, estás más débil de lo normal o te has caído, coméntalo hoy con tu médico o enfermera.",
            "Si hoy se marea, está más débil de lo normal o se ha caído, coméntalo hoy con su médico o enfermera."),
        ],
      };
    }
    return null;
  }

  if (m.tipo === "glucosa") {
    if (v < GLUCOSA_MUY_BAJA) {
      return {
        nivel: 3, sentido: "bajo", marca: "↓ muy bajo", repetir: false, sos: true,
        titulo: `El azúcar está muy bajo (menos de ${GLUCOSA_MUY_BAJA}).`,
        texto: [
          T("Tómate ya azúcar de acción rápida: medio vaso de zumo o de refresco normal (no light), o una cucharada de azúcar. Vuelve a medirlo a los 15 minutos.",
            "Si puede tragar bien, dale ya azúcar de acción rápida: medio vaso de zumo o de refresco normal (no light), o una cucharada de azúcar. Vuelve a medirlo a los 15 minutos."),
          T("Si te notas muy mareado, confuso o adormilado, o estás solo, llama al 112 antes de que vaya a más.",
            "Si está adormilado, confuso o no puede tragar, no le des nada por boca y llama al 112."),
        ],
      };
    }
    if (v >= GLUCOSA_MUY_ALTA) {
      return {
        nivel: 3, sentido: "alto", marca: "↑ muy alto", repetir: false, sos: true,
        titulo: `El azúcar está muy alto (${GLUCOSA_MUY_ALTA} o más).`,
        texto: [
          T("Si vomitas, te notas confuso, muy adormilado o te cuesta respirar: llama ya al 112.", "Si vomita, está confuso, muy adormilado o le cuesta respirar: llama ya al 112."),
          T("Si no, llama hoy a tu médico o a tu centro de salud. Mientras, bebe agua (no zumos ni refrescos).",
            "Si no, llama hoy a su médico o a su centro de salud. Mientras, que beba agua (no zumos ni refrescos)."),
        ],
      };
    }
    if (v < r.glucosaBaja) {
      return {
        nivel: 1, sentido: "bajo", marca: "↓ algo bajo", repetir: false, sos: false,
        titulo: `El azúcar está bajo (menos de ${r.glucosaBaja}).`,
        texto: [
          T("Tómate algo con azúcar de acción rápida (medio vaso de zumo o de refresco normal, no light) y vuelve a medirlo a los 15 minutos.",
            "Si puede tragar bien, dale algo con azúcar de acción rápida (medio vaso de zumo o de refresco normal, no light) y vuelve a medirlo a los 15 minutos."),
          T("Apúntalo para enseñárselo a tu médico o enfermera.", "Apúntalo para enseñárselo a su médico o enfermera."),
        ],
      };
    }
    const ayunas = contiene(m.notas, "ayunas", "antes de comer");
    const limiteAlto = ayunas ? r.glucosaAltaAyunas : r.glucosaAlta;
    if (v > limiteAlto) {
      return {
        nivel: 1, sentido: "alto", marca: "↑ algo alto", repetir: false, sos: false,
        titulo: `El azúcar está algo más alto de lo habitual (más de ${limiteAlto}${ayunas ? " en ayunas o antes de comer" : ""}).`,
        texto: [
          "Puede pasar tras una comida, con un catarro o con nervios.",
          T("Si se repite estos días, enséñaselo a tu médico o enfermera.", "Si se repite estos días, enséñaselo a su médico o enfermera."),
        ],
      };
    }
    return null;
  }

  if (m.tipo === "saturacion") {
    // Tras caminar es normal que baje un poco, pero no tanto: por debajo de (muy baja − 4) es aviso fuerte
    // aunque la nota diga «Tras caminar» (revisión de código 30-dic: con 82 % solo salía el aviso suave)
    const traCaminar = contiene(m.notas, "tras caminar") && v >= r.saturacionMuyBaja - 4;
    if (v <= r.saturacionMuyBaja && !traCaminar) {
      return {
        nivel: 3, sentido: "bajo", marca: "↓ baja", repetir: true, sos: true,
        titulo: `La saturación está baja (${r.saturacionMuyBaja} % o menos).`,
        texto: [
          T("Si te cuesta respirar, tienes los labios morados o te notas confuso: llama ya al 112 (o pide a alguien que llame).",
            "Si le cuesta respirar, tiene los labios morados o está confuso: llama ya al 112."),
          T("Si no, repítela ya, en reposo y con la mano caliente. Si vuelve a salir así, llama al 112.",
            "Si no, repítela ya, en reposo y con la mano caliente. Si vuelve a salir así, llama al 112."),
        ],
      };
    }
    if (v < r.saturacionBaja) {
      return {
        // Revisión de uso: con dificultad para respirar no se espera al centro de salud → botón SOS también aquí
        nivel: 1, sentido: "bajo", marca: "↓ algo baja", repetir: true, sos: true,
        titulo: "La saturación está algo baja.",
        texto: [
          T("Si te cuesta respirar, tienes los labios morados o estás muy adormilado: llama al 112.",
            "Si le cuesta respirar, tiene los labios morados o está muy adormilado: llama al 112."),
          traCaminar
            ? T("Tras caminar es normal que baje un poco. Repítela cuando lleves unos minutos sentado y en reposo.",
                "Tras caminar es normal que baje un poco. Repítela cuando lleve unos minutos sentado y en reposo.")
            : "Comprueba que la mano está caliente y quieta, sin esmalte de uñas, y repítela en unos minutos en reposo.",
          T("Si sigue así, llama hoy a tu centro de salud.", "Si sigue así, llama hoy a su centro de salud."),
        ],
      };
    }
    return null;
  }

  return null;
}

export const AVISO_ORIENTATIVO = "Orientativo. No sustituye lo que diga el médico.";

// ── Nivel 2: «Para enseñar a su médico» ─────────────────────────────────────
export const DIAS_REPETIDAS = 14;
export interface Repeticion { clave: string; persona: string; tipo: TipoMedicion; sentido: Sentido; n: number }

const NOMBRE_TIPO: Partial<Record<TipoMedicion, string>> = { tension: "tensión", glucosa: "azúcar", saturacion: "saturación" };
const SENTIDO_TXT: Record<string, Record<Sentido, string>> = {
  tension: { alto: "altas", bajo: "bajas" },
  glucosa: { alto: "altas", bajo: "bajas" },
  saturacion: { alto: "altas", bajo: "bajas" },
};

// 3 o más tomas fuera de las cifras, en el mismo sentido, en 2 días distintos o más, en los últimos 14 días.
// claveDe: la misma persona con varios nombres cuenta junta (ver personasMedicion.ts); nombre: cómo se la llama.
export function buscarRepetidas(
  lista: Medicion[], todos: ConjuntoRangos | null | undefined, hoy: string,
  claveDe: (m: Medicion) => string = (m) => m.persona, nombre: (clave: string) => string = (c) => c,
): Repeticion[] {
  const desde = sumarDiasStr(hoy, -(DIAS_REPETIDAS - 1));
  const grupos = new Map<string, { rep: Repeticion; dias: Set<string> }>();
  for (const m of lista) {
    if (!TIPOS_CON_AVISO.includes(m.tipo) || m.fecha < desde || m.fecha > hoy) continue;
    const c = claveDe(m);
    const a = evaluarMedicion(m, rangosDe(todos, c));
    if (!a) continue;
    const clave = `${c}|${m.tipo}|${a.sentido}`;
    const g = grupos.get(clave) ?? { rep: { clave: c, persona: nombre(c), tipo: m.tipo, sentido: a.sentido, n: 0 }, dias: new Set<string>() };
    g.rep.n++;
    g.dias.add(m.fecha);
    grupos.set(clave, g);
  }
  return Array.from(grupos.values()).filter((g) => g.rep.n >= 3 && g.dias.size >= 2).map((g) => g.rep);
}

// tuyas: en la pestaña «Yo» no se dice «de Yo» sino «tuyas»
export function textoRepeticion(r: Repeticion, tuyas = false): string {
  const quien = tuyas ? " tuyas" : "";
  const de = !tuyas && r.persona && r.persona !== "Mi familiar" ? ` de ${r.persona}` : "";
  return `En los últimos ${DIAS_REPETIDAS} días hay ${r.n} tomas${quien} de ${NOMBRE_TIPO[r.tipo] ?? r.tipo}${de} que han salido ${SENTIDO_TXT[r.tipo]?.[r.sentido] ?? ""}.`;
}
