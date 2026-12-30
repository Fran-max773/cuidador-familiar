"use client";
import { useState, useRef, useEffect } from "react";
import { Send, Bot } from "lucide-react";
import type { MensajeChat } from "@/types";
import { cn } from "@/lib/utils";

const TEXTO_BIENVENIDA_DEFAULT =
  "Hola. Estoy aquí para ayudarte. Puedes preguntarme sobre situaciones del día a día: agitación, desorientación, medicación, cómo comunicarte mejor… Cuéntame qué está pasando.";

// Conversación que llega desde «Qué hago» → «Seguir hablándolo» (sessionStorage, se borra al leerla)
export const CLAVE_CHAT_CONTINUAR = "cf_chat_continuar";

interface Props {
  endpoint?: string;
  mensajeInicial?: string;
}

export function ChatInterface({ endpoint = "/api/chat", mensajeInicial }: Props) {
  const [mensajes, setMensajes] = useState<MensajeChat[]>(() => [
    {
      id: "bienvenida",
      rol: "asistente",
      texto: mensajeInicial ?? TEXTO_BIENVENIDA_DEFAULT,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput]       = useState("");
  const [cargando, setCargando] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  // En useEffect (no en el estado inicial) para no descuadrar el render del servidor.
  // Sin poner el cursor en la caja: en el móvil abriría el teclado y taparía la respuesta.
  useEffect(() => {
    if (endpoint !== "/api/chat") return;
    try {
      const guardada = sessionStorage.getItem(CLAVE_CHAT_CONTINUAR);
      if (!guardada) return;
      sessionStorage.removeItem(CLAVE_CHAT_CONTINUAR);
      const { pregunta, respuesta } = JSON.parse(guardada) as { pregunta?: string; respuesta?: string };
      if (!pregunta || !respuesta) return;
      const ahora = new Date().toISOString();
      setMensajes([
        { id: "bienvenida", rol: "asistente", texto: "Seguimos con lo que me contaste en «Qué hago». Puedes preguntarme más o contarme cómo va.", timestamp: ahora },
        { id: "previa-u", rol: "usuario", texto: pregunta, timestamp: ahora },
        { id: "previa-a", rol: "asistente", texto: respuesta, timestamp: ahora },
      ]);
    } catch { /* si falla, se queda la bienvenida de siempre */ }
  }, [endpoint]);

  // Al abrir, el saludo se lee desde el principio; mientras piensa, al final (se ven los puntos);
  // al llegar una respuesta, desde su primera línea (si no, en cajas bajas solo se ve el final).
  useEffect(() => {
    const el = scrollAreaRef.current;
    if (!el) return;
    if (cargando) { el.scrollTop = el.scrollHeight; return; }
    if (mensajes.length <= 1) { el.scrollTop = 0; return; }
    const ultimo = el.lastElementChild as HTMLElement | null;
    el.scrollTop = ultimo ? Math.max(0, ultimo.offsetTop - 8) : el.scrollHeight;
  }, [mensajes, cargando]);

  const enviar = async () => {
    const texto = input.trim();
    if (!texto || cargando) return;
    setInput("");

    const msgUsuario: MensajeChat = {
      id: crypto.randomUUID(),
      rol: "usuario",
      texto,
      timestamp: new Date().toISOString(),
    };

    const historialActualizado = [...mensajes, msgUsuario];
    setMensajes(historialActualizado);
    setCargando(true);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensajes: historialActualizado }),
      });
      const data = await res.json();
      const textoRespuesta = res.ok
        ? data.respuesta
        : res.status === 429 && data.error
          ? data.error
          : "Lo siento, ha habido un problema al conectar. Inténtalo de nuevo.";

      setMensajes((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          rol: "asistente",
          texto: textoRespuesta,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch {
      setMensajes((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          rol: "asistente",
          texto: "No se ha podido conectar. Comprueba tu conexión e inténtalo de nuevo.",
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div ref={scrollAreaRef} className="relative flex-1 overflow-y-auto space-y-4 pb-4">
        {mensajes.map((msg) => (
          <div
            key={msg.id}
            className={cn("flex gap-3", msg.rol === "usuario" ? "flex-row-reverse" : "flex-row")}
          >
            {msg.rol === "asistente" && (
              <div className="w-9 h-9 rounded-full bg-sage-100 flex-shrink-0 flex items-center justify-center text-sage-600">
                <Bot size={18} />
              </div>
            )}
            <div
              className={cn(
                "max-w-[80%] px-4 py-3 rounded-2xl text-base leading-relaxed whitespace-pre-wrap",
                msg.rol === "usuario"
                  ? "bg-sage-500 text-white rounded-tr-sm"
                  : "bg-white border border-beige-200 text-gray-800 rounded-tl-sm"
              )}
            >
              {msg.rol === "asistente" ? msg.texto.replace(/\*\*/g, "") : msg.texto}
            </div>
          </div>
        ))}

        {cargando && (
          <div className="flex gap-3">
            <div className="w-9 h-9 rounded-full bg-sage-100 flex-shrink-0 flex items-center justify-center text-sage-600">
              <Bot size={18} />
            </div>
            <div className="bg-white border border-beige-200 px-4 py-3 rounded-2xl rounded-tl-sm">
              <div className="flex gap-1.5 items-center h-5">
                <span className="w-2 h-2 bg-sage-300 rounded-full animate-bounce [animation-delay:0ms]" />
                <span className="w-2 h-2 bg-sage-300 rounded-full animate-bounce [animation-delay:150ms]" />
                <span className="w-2 h-2 bg-sage-300 rounded-full animate-bounce [animation-delay:300ms]" />
              </div>
            </div>
          </div>
        )}

      </div>

      <div className="flex gap-2 pt-3 border-t border-beige-200">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && enviar()}
          placeholder="Escribe tu pregunta…"
          className="flex-1 px-4 py-3 rounded-xl border border-beige-200 focus:outline-none focus:ring-2 focus:ring-sage-300 text-gray-800"
        />
        <button
          onClick={enviar}
          disabled={!input.trim() || cargando}
          className="w-12 h-12 bg-sage-500 text-white rounded-xl flex items-center justify-center hover:bg-sage-600 transition-colors disabled:opacity-50"
          aria-label="Enviar"
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  );
}
