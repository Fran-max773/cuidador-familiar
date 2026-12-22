"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { HeartHandshake, X } from "lucide-react";

// Bienvenida de primer uso (22-dic-2026). Dice en 3 líneas qué es la app y por dónde empezar.
// Se muestra hasta que se cierra; el cierre se recuerda en este dispositivo.
const CLAVE = "cf_bienvenida_vista";

export function TarjetaGuia() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try { setVisible(localStorage.getItem(CLAVE) !== "1"); } catch { setVisible(true); }
  }, []);

  const cerrar = () => {
    setVisible(false);
    try { localStorage.setItem(CLAVE, "1"); } catch { /* sin almacenamiento */ }
  };

  if (!visible) return null;

  return (
    <div className="relative bg-gradient-to-br from-sky-50 to-sky-100 border border-sky-200 rounded-3xl p-4 mb-4">
      <button
        onClick={cerrar}
        className="absolute top-3 right-3 w-7 h-7 flex items-center justify-center text-sky-400 hover:text-sky-600"
        aria-label="Cerrar la bienvenida"
      >
        <X size={16} />
      </button>
      <div className="flex items-center gap-3 pr-8">
        <div className="w-10 h-10 bg-sky-500 rounded-2xl flex items-center justify-center flex-shrink-0">
          <HeartHandshake size={20} className="text-white" />
        </div>
        <p className="font-semibold text-sky-900 text-[15px] leading-snug">
          Organiza el cuidado de tu familiar en un solo sitio
        </p>
      </div>
      <ul className="mt-3 space-y-1 text-sm text-sky-800">
        <li>✅ Gratis y sin registrarte</li>
        <li>🔒 Lo que apuntas se queda en tu móvil</li>
        <li>👨‍👩‍👧 Si quieres, la compartes con tus hermanos</li>
      </ul>
      <div className="mt-4 flex gap-2">
        <a
          href="#medicacion"
          onClick={cerrar}
          className="flex-1 flex items-center justify-center text-center bg-sky-600 text-white text-sm font-semibold py-2.5 rounded-2xl active:scale-95 transition-transform"
        >
          Empieza por la medicación
        </a>
        <Link
          href="/guia"
          className="flex-1 flex items-center justify-center text-center bg-white text-sky-700 border border-sky-200 text-sm font-semibold py-2.5 rounded-2xl active:scale-95 transition-transform"
        >
          Cómo funciona
        </Link>
      </div>
    </div>
  );
}
