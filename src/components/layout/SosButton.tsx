"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Phone } from "lucide-react";

// Botón SOS de la barra naranja de arriba (28-dic-2026). Antes flotaba abajo a la derecha y
// tapaba el «Añadir» de la última tarjeta de Hoy; arriba se encuentra igual de rápido y no tapa nada.
export function SosButton() {
  const pathname = usePathname();
  // En Emergencias ya se está; en el informe es una página para preparar en calma, no de urgencia
  if (pathname === "/emergencias" || pathname === "/informe") return null;

  return (
    <Link
      href="/emergencias"
      className="flex-shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] px-3 rounded-full bg-red-600 hover:bg-red-700 active:scale-95 text-white text-sm font-bold tracking-wide shadow-md ring-2 ring-white/70 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white transition-all"
      aria-label="Emergencias SOS"
    >
      <Phone size={16} fill="white" aria-hidden />
      SOS
    </Link>
  );
}
