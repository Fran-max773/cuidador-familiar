"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HeartHandshake, ChevronLeft, HelpCircle, BookMarked } from "lucide-react";
import { cn } from "@/lib/utils";
import { SosButton } from "./SosButton";
import { AvisoSosArriba } from "./AvisoSosArriba";

const rutas: Record<string, string> = {
  "/que-hago-si": "Qué hago si…",
  "/bienestar":   "Mi bienestar",
  "/asistente":   "Asistente",
  "/perfil":      "Perfil",
  "/emergencias": "Emergencias",
  "/grupo":       "Grupo familiar",
  "/historial":   "Historial e impresión",
  "/informe":     "Informe para el médico",
  "/mediciones":  "Mediciones",
  "/guia":        "Guía de uso",
};

// Fecha de hoy para la barra del Inicio (28-dic, al quitar la banda naranja). Se calcula en el navegador
// (no al compilar): sin errores de hidratación y con el día local. Si la app queda abierta de un día para otro,
// VolverAHoyNuevoDia recarga la página y se recalcula.
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
function useFechaCorta(pathname: string) {
  const [f, setF] = useState<{ largo: string; corto: string } | null>(null);
  useEffect(() => {
    const d = new Date();
    const dia = DIAS[d.getDay()];
    const may = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    setF({ largo: `${may(dia)}, ${d.getDate()} ${MESES[d.getMonth()]}`, corto: `${may(dia.slice(0, 3))} ${d.getDate()} ${MESES[d.getMonth()]}` });
    // Se recalcula al cambiar de pantalla: el Header vive en el layout y no se vuelve a montar al navegar
  }, [pathname]);
  return f;
}

// Textos blancos sobre el naranja claro de la derecha: blanco puro, negrita y sombra para que se lean (punto 9, 28-dic)
const SOMBRA = "[text-shadow:0_1px_2px_rgba(0,0,0,0.35)]";
// «Manual» y «Ayuda»: en fila desde 470 px; debajo, el icono con su palabra pequeña debajo
// (la revisión de uso vio que el libro sin texto parecía un marcapáginas). Zona de toque de 44 px.
const ENLACE = "flex-shrink-0 flex items-center justify-center min-h-[44px] min-w-[44px] whitespace-nowrap text-white hover:text-white/80 transition-colors drop-shadow-sm flex-col gap-0.5 min-[470px]:flex-row min-[470px]:gap-1.5";
const PALABRA = "text-[11px] leading-none font-bold min-[470px]:text-xs min-[470px]:leading-normal";

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const esHome = pathname === "/";
  const fecha = useFechaCorta(pathname);

  return (
    <header className={cn(
      "sticky top-0 z-40 safe-area-pt print:hidden",
      esHome
        ? "bg-gradient-to-r from-warm-600 to-warm-300"
        : "bg-gradient-to-r from-warm-600 to-warm-300 shadow-sm"
    )}>
      <div className="relative max-w-2xl mx-auto px-4 h-14 flex items-center gap-2 max-[359px]:px-3 max-[359px]:gap-1">
        {esHome ? (
          <>
            <Link href="/" className="flex items-center text-white flex-shrink-0 drop-shadow-sm" aria-label="Cuidador Familiar: inicio">
              <HeartHandshake size={24} strokeWidth={2.25} />
            </Link>
            {/* Día entero desde 390 px («Miércoles, 30 dic»); debajo «Mié 30 dic» (con botones de 44 px no cabe entero) */}
            <p className={cn("min-w-0 truncate text-sm font-bold text-white", SOMBRA)}>
              {fecha ? (<><span className="hidden min-[390px]:inline">{fecha.largo}</span><span className="min-[390px]:hidden">{fecha.corto}</span></>) : "\u00a0"}
            </p>
            <a
              href="https://tograndparents.com/manual-cuidador-familiar/?utm_source=cuidador-familiar&utm_medium=app&utm_campaign=ebook"
              target="_blank"
              rel="noopener noreferrer"
              className={cn("ml-auto", ENLACE, SOMBRA)}
              aria-label="Ebook: Manual práctico del cuidador familiar"
            >
              <BookMarked size={18} />
              <span className={PALABRA}>Manual<span className="hidden min-[470px]:inline"> gratis</span></span>
            </a>
            <Link href="/guia" className={cn(ENLACE, "mr-1", SOMBRA)} aria-label="Ayuda">
              <HelpCircle size={18} />
              <span className={PALABRA}>Ayuda</span>
            </Link>
            <SosButton />
            <AvisoSosArriba />
          </>
        ) : (
          <>
            <button
              onClick={() => router.back()}
              className="flex items-center justify-center text-white/90 hover:text-white transition-colors flex-shrink-0 -ml-2 min-w-[44px] min-h-[44px]"
              aria-label="Volver"
            >
              <ChevronLeft size={26} strokeWidth={2.5} />
            </button>
            <h1 className="flex-1 min-w-0 truncate text-lg max-[359px]:text-base font-semibold text-white">
              {rutas[pathname] ?? "Cuidador Familiar"}
            </h1>
            <SosButton />
          </>
        )}
      </div>
    </header>
  );
}
