import { auth } from "@clerk/nextjs/server";
import type { BoardEvent, BoardRequest } from "@/lib/domain";
import { runBoard, errMsg } from "@/lib/server/board";

export const maxDuration = 300;

// Streams board progress as newline-delimited JSON (one BoardEvent per line).
export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) return new Response("Unauthorized", { status: 401 });

  const body = (await request.json()) as BoardRequest;
  if (!body?.question?.trim() || !body.business) return new Response("Bad request", { status: 400 });
  body.question = body.question.slice(0, 2000);
  body.window = (body.window ?? []).slice(-4);
  body.facts = body.facts ?? [];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (e: BoardEvent) => controller.enqueue(encoder.encode(JSON.stringify(e) + "\n"));
      try {
        await runBoard(body, emit);
      } catch (e) {
        emit({ type: "error", message: errMsg(e) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" },
  });
}
