"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Pill, CheckSquare, Calendar,
  Lightbulb, Heart, MessageSquare, Users, User, Phone,
  History, BookOpen, MessageCircle, Home, Activity,
} from "lucide-react";
import { ChatInterface } from "@/components/asistente/ChatInterface";
import type { PerfilFamiliar } from "@/types";

const secciones = [
  {
    emoji: "🏠",
    bg: "bg-sage-100",
    href: "/",
    LinkIcono: Home,
    linkTexto: "Ve a la página de Hoy",
    titulo: "La página de Hoy",
    descripcion:
      "Tu punto de partida cada mañana. Medicamentos, tareas y citas del día en un solo vistazo.",
    tips: [
      "Ábrela cada día para ver qué hay pendiente",
      "Las secciones están ordenadas por prioridad: medicación, tareas, citas y mediciones",
      "Toca 'Ver historial' al pie de cada sección para revisar días pasados",
    ],
  },
  {
    emoji: "💊",
    bg: "bg-sky-100",
    href: "/#medicacion",
    LinkIcono: Pill,
    linkTexto: "Ve a Medicación",
    titulo: "Medicación",
    descripcion:
      "Gestiona todos los medicamentos con sus horarios. Toca el círculo para marcar cada toma como administrada.",
    tips: [
      "¿Olvidaste marcar una toma? Usa 'Corrección de tomas' (hasta 60 días atrás)",
      "Puedes añadir varios horarios al mismo medicamento",
      "¿También tomas tus pastillas? Al añadir, elige «Para mí»: salen aparte en «Mis pastillas» y en tu informe",
      "El historial muestra un calendario visual del cumplimiento",
    ],
  },
  {
    emoji: "✅",
    bg: "bg-sage-100",
    href: "/#tareas",
    LinkIcono: CheckSquare,
    linkTexto: "Ve a Tareas",
    titulo: "Tareas",
    descripcion:
      "Organiza el día a día: baño, comidas, paseos, ejercicios… Marca cada una cuando la completes.",
    tips: [
      "Toca ⚠ para marcar una tarea como urgente",
      "Puedes corregir tareas no marcadas de días anteriores",
      "En grupos familiares, las tareas pueden asignarse a personas concretas",
      "Verás quién pidió cada tarea y quién la completó; archívala cuando ya la hayas visto",
    ],
  },
  {
    emoji: "📅",
    bg: "bg-amber-100",
    href: "/#citas",
    LinkIcono: Calendar,
    linkTexto: "Ve a Citas",
    titulo: "Citas",
    descripcion:
      "Anota visitas médicas, análisis y hospitalizaciones. La app te avisa si hay citas pasadas sin confirmar.",
    tips: [
      "Toca el check-circle para marcar una cita como realizada",
      "Añade el lugar de la cita para llevar la información a la consulta",
      "Pásala a tu calendario con «Google Calendar» u «Otro calendario» (este incluye avisos 1 día y 2 horas antes)",
      "El historial permite imprimirlo en A4 para el médico",
    ],
  },
  {
    emoji: "🩺",
    bg: "bg-rose-100",
    href: "/mediciones",
    LinkIcono: Activity,
    linkTexto: "Ve a Mediciones",
    titulo: "Mediciones",
    descripcion:
      "Apunta la tensión, el azúcar, la temperatura, el peso, la saturación o el pulso, de tu familiar, tuyos o de otra persona.",
    tips: [
      "Elige a quién se le ha tomado cada medición y añade una nota si quieres (en ayunas, en reposo…)",
      "En un grupo familiar, las de tu familiar se comparten; las tuyas o de otras personas se quedan solo en tu móvil (🔒), salvo que actives «Compartir con el grupo»",
      "En la página de Mediciones verás un gráfico de cómo evoluciona cada una",
      "En la tensión, el azúcar y la saturación, la app marca con palabras las tomas que salen de lo habitual y, si se repiten, sugiere enseñárselas al médico. Son avisos orientativos: si su médico le ha dado otras cifras, ponlas en «Cambiar cuándo avisa la app»",
    ],
  },
  {
    emoji: "💡",
    bg: "bg-yellow-100",
    href: "/que-hago-si",
    LinkIcono: Lightbulb,
    linkTexto: "Ve a Qué hago si…",
    titulo: "Qué hago si…",
    descripcion:
      "Guía rápida para situaciones difíciles: agitación, desorientación, caídas, rechazo a comer…",
    tips: [
      "Cada situación explica qué puede estar pasando, qué evitar y qué hacer",
      "Al final hay un cuadro para describir una situación no listada",
      "Accede desde la pestaña 'Qué hago' de la barra inferior",
    ],
  },
  {
    emoji: "❤️",
    bg: "bg-rose-100",
    href: "/bienestar",
    LinkIcono: Heart,
    linkTexto: "Ve a Mi bienestar",
    titulo: "Mi bienestar",
    descripcion:
      "Cuidarte a ti también es parte del cuidado. Haz un check-in rápido cada día para registrar cómo te encuentras.",
    tips: [
      "Solo te lleva 30 segundos completarlo",
      "El gráfico semanal te ayuda a detectar señales de agotamiento",
      "Tus datos de bienestar son privados y no se comparten con el grupo",
    ],
  },
  {
    emoji: "🤖",
    bg: "bg-violet-100",
    href: "/asistente",
    LinkIcono: MessageSquare,
    linkTexto: "Ve al Asistente IA",
    titulo: "Asistente IA",
    descripcion:
      "Un asistente de inteligencia artificial disponible siempre para preguntarle lo que necesites sobre el cuidado.",
    tips: [
      "También llegas desde «Qué hago» → «Otra situación»: debajo de la respuesta, «Seguir hablándolo»",
      "Puedes pedirle frases concretas para hablar con tu familiar",
      "Te orienta en situaciones difíciles, pero no sustituye al médico",
      "El historial del chat no se guarda entre sesiones",
    ],
  },
  {
    emoji: "👨‍👩‍👧",
    bg: "bg-sky-100",
    href: "/grupo",
    LinkIcono: Users,
    linkTexto: "Ve a Familia",
    titulo: "Familia",
    descripcion:
      "Compartir el cuidado con otros familiares para que todos veáis las mismas medicaciones, tareas y citas, al momento.",
    tips: [
      "Quien cuida más crea el grupo y comparte el código con el resto de la familia",
      "Cada uno se une desde su móvil con ese código: no hace falta registrarse",
      "Las tareas se pueden asignar a una persona y se ve quién marcó cada toma",
    ],
  },
  {
    emoji: "📞",
    bg: "bg-red-100",
    href: "/emergencias",
    LinkIcono: Phone,
    linkTexto: "Ve a Emergencias",
    titulo: "Emergencias",
    descripcion:
      "Guarda los contactos clave y accede a ellos en segundos. El botón SOS rojo te lleva directamente a tus contactos de emergencia y a los números 112/061 para que puedas llamar tú mismo.",
    tips: [
      "Añade el teléfono del médico, especialistas y familiares de confianza",
      "El botón rojo SOS está arriba a la derecha, en la barra naranja de todas las pantallas",
      "El SOS no llama, no avisa ni comparte tu ubicación de forma automática: es un acceso rápido para que llames tú",
      "En una emergencia real, llama siempre al 112",
    ],
  },
  {
    emoji: "👤",
    bg: "bg-violet-100",
    href: "/perfil",
    LinkIcono: User,
    linkTexto: "Ve a Perfil",
    titulo: "Perfil",
    descripcion:
      "Guarda los datos de tu familiar: nombre, edad, diagnóstico, medicación habitual, médico de referencia, alergias y contactos de emergencia. La app los usa para personalizar la experiencia.",
    tips: [
      "Añade el nombre para que la app te llame por él en los mensajes",
      "Anota el diagnóstico y la medicación habitual para tenerlos siempre a mano",
      "Los datos del perfil son privados y solo se guardan en tu dispositivo",
    ],
  },
  {
    emoji: "📋",
    bg: "bg-gray-100",
    href: "/historial",
    LinkIcono: History,
    linkTexto: "Ve al Historial",
    titulo: "Historial",
    descripcion:
      "Revisa el registro completo de medicaciones, tareas y citas con vista lista o calendario.",
    tips: [
      "Filtra por medicación, tareas o citas usando las pestañas",
      "Ajusta el rango de fechas con el selector",
      "El botón de impresión abre el diálogo del navegador; desde ahí puedes elegir 'Guardar como PDF' para el médico",
    ],
  },
];

export default function GuiaPage() {
  const [nombreFamiliar, setNombreFamiliar] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("cf_perfil");
      if (raw) {
        const perfil: PerfilFamiliar = JSON.parse(raw);
        if (perfil.nombre) setNombreFamiliar(perfil.nombre);
      }
    } catch {}
  }, []);

  return (
    <div className="space-y-5 pb-10">
      {/* Header personalizado */}
      <div className="bg-gradient-to-br from-sky-600 to-sky-500 rounded-3xl p-6 text-white">
        <BookOpen size={30} className="mb-3 opacity-90" />
        <h2 className="text-2xl font-bold mb-2 leading-tight">
          {nombreFamiliar
            ? `Cuidando a ${nombreFamiliar}`
            : "Bienvenido a Cuidador Familiar"}
        </h2>
        <p className="text-sky-100 text-base leading-relaxed">
          {nombreFamiliar
            ? `Esta app está diseñada para ayudarte a organizar el cuidado de ${nombreFamiliar} sin olvidarte de nada, y coordinarte con el resto de la familia.`
            : "Esta app está diseñada para ayudarte a organizar el cuidado de tu familiar sin olvidarte de nada, y coordinarte con el resto de la familia."}
        </p>
      </div>

      {/* Secciones */}
      <div className="space-y-3">
        {secciones.map(({ emoji, bg, href, LinkIcono, linkTexto, titulo, descripcion, tips }) => (
          <div key={titulo} className="bg-white rounded-3xl border border-beige-200 p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0 text-xl ${bg}`}>
                {emoji}
              </div>
              <h3 className="font-semibold text-gray-800 text-lg">{titulo}</h3>
            </div>
            <p className="text-gray-600 text-base leading-relaxed">{descripcion}</p>
            <ul className="space-y-2">
              {tips.map((tip) => (
                <li key={tip} className="flex items-start gap-2 text-sm text-gray-500">
                  <span className="mt-0.5 text-sage-400 font-bold flex-shrink-0">·</span>
                  {tip}
                </li>
              ))}
            </ul>
            <Link
              href={href}
              className="inline-flex items-center gap-1.5 text-base font-medium text-sage-600 hover:text-sage-700 transition-colors pt-1"
            >
              <LinkIcono size={15} />
              {linkTexto}
            </Link>
          </div>
        ))}
      </div>

      {/* Chat IA especializado */}
      <div className="bg-white rounded-3xl border border-beige-200 overflow-hidden">
        <div className="bg-gradient-to-r from-sage-500 to-sage-400 px-5 py-4 flex items-center gap-3">
          <MessageCircle size={22} className="text-white" />
          <div>
            <p className="font-semibold text-white text-sm">¿Tienes alguna duda?</p>
            <p className="text-sage-100 text-xs">Pregúntale a la IA sobre cómo usar la app</p>
          </div>
        </div>
        <div className="p-4 h-[28rem] flex flex-col">
          <ChatInterface
            endpoint="/api/chat-guia"
            mensajeInicial="Hola, soy tu asistente de ayuda. Pregúntame lo que necesites sobre cómo usar Cuidador Familiar: cómo añadir una medicación, cómo funciona la corrección de tomas, cómo crear un grupo familiar… Estoy aquí para ayudarte."
          />
        </div>
      </div>
    </div>
  );
}
