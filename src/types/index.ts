export interface Medicacion {
  id: string;
  nombre: string;
  horas: string[];          // una o varias horas del día
  dosis: string;
  fechaInicio: string;
  fechaFin: string;
  completadasEn: string[];  // claves "YYYY-MM-DD_HH:MM" por toma
  tomasInfo?: Record<string, TomaInfo>; // por clave: quién la marcó y cuándo (desde dic-2026)
  para?: string;            // de quién es: "" = la persona cuidada, "__yo__" o el nombre del miembro (lib/paraQuien.ts)
}

export interface TomaInfo {
  por: string; // nombre de quien la marcó ("" sin grupo)
  en: string;  // momento en que se marcó (ISO)
}

export interface Tarea {
  id: string;
  texto: string;
  completada: boolean;
  fecha: string;
  prioridad: "alta" | "normal" | "baja";
  completadaPor?: string;
  asignadaA?: string;
  creadaPor?: string;
  descartada?: boolean;     // de un día pasado, ya no hace falta hacerla (sigue en el historial)
  serieId?: string;         // si nace de una tarea que se repite (TareaRepetida.id)
}

// Regla de una tarea que se repite: cada día que toca se crea una Tarea normal con serieId
export interface TareaRepetida {
  id: string;
  texto: string;
  asignadaA?: string;
  creadaPor?: string;
  frecuencia: "dia" | "semana" | "mes";
  diasSemana: number[];     // 0 = domingo … 6 = sábado (solo "semana")
  diaMes?: number | null;   // 1-31 (solo "mes"; en meses más cortos, el último día)
  desde: string;            // primer día en que puede tocar
  activa: boolean;
  ultimaGenerada?: string | null; // última fecha ya creada: una tarea borrada o movida no vuelve a salir
}

export interface Cita {
  id: string;
  tipo: "medico" | "hospital" | "analisis" | "otro";
  titulo: string;
  fecha: string;
  hora: string;
  lugar?: string;
  notas?: string;
  realizada?: boolean;
  para?: string;            // de quién es (como en Medicacion)
}

export type TipoMedicion = "tension" | "glucosa" | "temperatura" | "peso" | "saturacion" | "pulso";

export interface Medicion {
  id: string;
  tipo: TipoMedicion;
  valor: number;
  valor2?: number | null;   // solo tensión: mínima (diastólica); valor = máxima (sistólica)
  persona: string;          // a quién se le ha tomado
  fecha: string;
  hora: string;
  notas?: string;
  registradaPor?: string;   // quién la apuntó (en grupo)
  privada?: boolean;        // derivado, no se guarda: en grupo, true si vive solo en este dispositivo
}

export interface ContactoEmergencia {
  id: string;
  nombre: string;
  telefono: string;
}

export interface PerfilFamiliar {
  nombre: string;
  edad: string;
  diagnostico: string;
  medicacion: string;
  medico: string;
  telefonoEmergencia: string; // legacy — se migra a contactosEmergencia
  alergias: string;
  contactosEmergencia: ContactoEmergencia[];
}

export interface CheckinBienestar {
  id: string;
  fecha: string;
  comoTeEncuentras: number;
  hasDormidoBien: number;
  tesSientesAgotado: number;
  hasTenidoTiempoParaTi: number;
  puntuacionTotal: number;
  nivel: "bajo" | "moderado" | "alto";
}

export interface MensajeChat {
  id: string;
  rol: "usuario" | "asistente";
  texto: string;
  timestamp: string;
}

export interface SituacionFrecuente {
  id: string;
  titulo: string;
  quePasando: string[];
  queEvitar: string[];
  queHacer: string[];
  fraseRecomendada: string;
}

export interface ConocimientoBase {
  palabrasClave: string[];
  respuesta: string;
}

// Diario de incidencias (tanda 3, 28-dic-2026): «se ha caído», «noche mala»… con fecha y hora
export type TipoIncidencia = "caida" | "noche" | "comida" | "confusion" | "fiebre" | "orina" | "otra";

export interface Incidencia {
  id: string;
  fecha: string;
  hora: string;
  tipo: TipoIncidencia;
  texto: string;
  apuntadaPor?: string;     // en grupo, quién la apuntó
}
