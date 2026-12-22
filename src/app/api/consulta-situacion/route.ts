import OpenAI from "openai";
import { NextRequest, NextResponse } from "next/server";
import { superaLimite, MENSAJE_LIMITE } from "@/lib/limiteIA";

const SYSTEM_PROMPT = `Eres un asistente especializado en apoyo a cuidadores familiares de personas mayores con deterioro cognitivo leve o principios de Alzheimer.

Tu misión es ofrecer orientación práctica, empática y comprensible para personas de 45 a 70 años sin formación sanitaria.

Cuando el cuidador describa una situación:
1. Explica brevemente qué puede estar ocurriendo (en 1-2 frases).
2. Da 2-3 consejos concretos y fáciles de aplicar, escritos como párrafos cortos, no como lista larga.
3. Si corresponde, sugiere una frase corta que puedan decirle al familiar.

Usa siempre un tono cálido, tranquilizador y sin tecnicismos médicos.
Responde en español. Máximo 220 palabras. No uses cabeceras ni asteriscos, solo texto natural.`;

export async function POST(req: NextRequest) {
  if (superaLimite(req)) {
    return NextResponse.json({ error: MENSAJE_LIMITE }, { status: 429 });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey.startsWith("sk-...")) {
    return NextResponse.json(
      { error: "La función de IA no está configurada. Contacta con el administrador." },
      { status: 500 }
    );
  }

  let situacion: string;
  try {
    const body = await req.json();
    situacion = body.situacion;
  } catch {
    return NextResponse.json({ error: "Petición inválida" }, { status: 400 });
  }

  if (!situacion?.trim()) {
    return NextResponse.json({ error: "Texto vacío" }, { status: 400 });
  }

  try {
    const openai = new OpenAI({ apiKey });
    const completion = await openai.chat.completions.create({
      model: "gpt-6-luna",
      reasoning_effort: "none" as never, // el SDK v4 no tipa "none"; la API sí lo acepta (gpt-6-luna)
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: situacion.trim() },
      ],
      max_completion_tokens: 350,
      temperature: 0.5,
    });

    const respuesta = completion.choices[0]?.message?.content ?? "";
    return NextResponse.json({ respuesta });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Error desconocido";
    console.error("[consulta-situacion] Error OpenAI:", msg);
    return NextResponse.json(
      { error: "No se pudo conectar con la IA. Inténtalo de nuevo en unos segundos." },
      { status: 500 }
    );
  }
}
