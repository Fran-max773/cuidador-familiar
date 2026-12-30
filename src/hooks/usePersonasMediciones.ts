"use client";
// Quién es quién en las mediciones de ESTE móvil: persona cuidada, yo, miembros del grupo (30-dic-2026).
// Lo usan Mediciones, Hoy, Historial y el informe, para que las pestañas, las marcas y «se repite»
// clasifiquen igual en todas partes.
import { useEffect, useState } from "react";
import { getSesion } from "@/hooks/useGrupo";
import { useMiembros } from "@/hooks/useMiembros";
import { elegirPersonas, type Personas } from "@/lib/personasMedicion";
import type { Medicion, PerfilFamiliar } from "@/types";

export function usePersonasMediciones(mediciones: Medicion[]): Personas {
  const [perfilNombre, setPerfilNombre] = useState("");
  const [sesion] = useState(getSesion);
  const miembros = useMiembros();
  useEffect(() => {
    try { setPerfilNombre((JSON.parse(localStorage.getItem("cf_perfil") ?? "null") as PerfilFamiliar | null)?.nombre?.trim() ?? ""); } catch { /* ignorar */ }
  }, []);
  return elegirPersonas(perfilNombre, mediciones, sesion?.miNombre ?? null, miembros);
}
