// Límite sencillo de peticiones a la IA por IP (22-dic-2026).
// En memoria de cada instancia de Vercel: no es exacto (cada instancia lleva su cuenta y se reinicia al enfriarse),
// pero corta un abuso de un solo origen sin depender de otra base de datos. El tope duro de gasto sigue
// en el proyecto de OpenAI (5 US$/mes).
import { NextRequest } from "next/server";

const MAX_POR_DIA = 25; // 40 hasta el 30-dic-2026; un cuidador real rara vez pasa de 10-15 al día
const cuentas = new Map<string, { dia: string; n: number }>();

export function superaLimite(req: NextRequest): boolean {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.ip || "desconocida";
  const dia = new Date().toISOString().slice(0, 10);
  const c = cuentas.get(ip);
  if (!c || c.dia !== dia) {
    if (cuentas.size > 5000) cuentas.clear();
    cuentas.set(ip, { dia, n: 1 });
    return false;
  }
  c.n += 1;
  return c.n > MAX_POR_DIA;
}

export const MENSAJE_LIMITE =
  "Has llegado al máximo de consultas de hoy. Mañana vuelve a estar disponible. Mientras, las guías de «Qué hago» siguen funcionando sin límite, y si es una urgencia llama al 112 o pulsa SOS.";
