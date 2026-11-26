import { auth } from "@clerk/nextjs/server";
import { groq, MODELS } from "@/lib/server/groq";

// Voice → text with Groq Whisper (English and Hinglish).
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const form = await request.formData();
  const file = form.get("audio");
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "No audio received" }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return Response.json({ error: "Recording too long" }, { status: 413 });

  try {
    const t = await groq().audio.transcriptions.create({
      file,
      model: MODELS.whisper,
      prompt: "Indian startup founder speaking English or Hinglish about pricing, GST, funding, customers. ₹ rupees, lakh, crore.",
      response_format: "json",
    });
    return Response.json({ text: t.text.trim() });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Transcription failed" }, { status: 502 });
  }
}
