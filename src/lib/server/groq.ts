import "server-only";
import Groq from "groq-sdk";

// Model tiers. Each Groq model has its own per-minute / per-day budget,
// so work is spread across several models.
export const MODELS = {
  strategist: "openai/gpt-oss-120b", // large: plan + verdict
  execA: "openai/gpt-oss-20b", // medium: executives
  execB: "qwen/qwen3.8-27b", // medium: executives + Arguers (different model family)
  safety: "openai/gpt-oss-safeguard-20b", // small: safety classification
  whisper: "whisper-large-v3-turbo",
} as const;

let client: Groq | null = null;
export function groq() {
  if (!process.env.GROQ_API_KEY) throw new Error("GROQ_API_KEY is not set in .env.local");
  client ??= new Groq({ apiKey: process.env.GROQ_API_KEY, maxRetries: 4, timeout: 90_000 });
  return client;
}

/** One model call that must return a JSON object. Retries once on bad JSON. */
export async function callJSON<T>(opts: {
  model: string;
  system: string;
  user: string;
  maxTokens?: number;
}): Promise<T> {
  const extra = opts.model.startsWith("openai/")
    ? { reasoning_effort: "low" as const }
    : { reasoning_format: "hidden" as const };

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await groq().chat.completions.create({
        model: opts.model,
        ...extra,
        temperature: 0.4,
        max_completion_tokens: opts.maxTokens ?? 1200,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      });
      const text = res.choices[0]?.message?.content ?? "";
      return parseJSON<T>(text);
    } catch (e) {
      lastErr = e;
      // Retry here only for bad JSON (incl. Groq's 400 json_validate_failed);
      // HTTP 429/5xx retries are handled by the SDK.
      const status = (e as { status?: number })?.status;
      if (!(e instanceof SyntaxError) && status !== 400) throw e;
    }
  }
  throw lastErr;
}

function parseJSON<T>(text: string): T {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) return JSON.parse(m[0]) as T;
    throw new SyntaxError("Model did not return JSON");
  }
}
