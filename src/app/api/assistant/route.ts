import { NextRequest } from "next/server";
import { z } from "zod";
import { answerFromDemoData, assistantSources, projectSnapshot } from "@/lib/assistant";

const requestSchema = z.object({
  question: z.string().trim().min(1).max(600),
});

function event(type: string, value: Record<string, unknown>) {
  return `event: ${type}\ndata: ${JSON.stringify({ type, ...value })}\n\n`;
}

function splitIntoChunks(text: string, size = 10) {
  const words = text.split(/(\s+)/);
  const chunks: string[] = [];
  for (let index = 0; index < words.length; index += size) {
    chunks.push(words.slice(index, index + size).join(""));
  }
  return chunks.filter(Boolean);
}

async function requestProviderAnswer(question: string, signal: AbortSignal) {
  const baseUrl = process.env.AI_PROVIDER_BASE_URL?.replace(/\/+$/, "");
  const apiKey = process.env.AI_API_KEY;
  const model = process.env.AI_MODEL;
  if (!baseUrl || !apiKey || !model) return null;

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      stream: false,
      temperature: 0.2,
      messages: [
        {
          role: "system",
          content:
            "You are WorkSphere's project assistant. Answer only using the supplied project snapshot. Be concise, name any uncertainty, and never invent project facts. The snapshot is demo data.",
        },
        {
          role: "user",
          content: `Project snapshot:\n${JSON.stringify(projectSnapshot)}\n\nQuestion: ${question}`,
        },
      ],
    }),
    signal,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`AI provider returned HTTP ${response.status}`);
  }

  const payload: unknown = await response.json();
  const parsed = z.object({
    choices: z.array(z.object({
      message: z.object({ content: z.string().min(1) }),
    })).min(1),
  }).safeParse(payload);
  if (!parsed.success) throw new Error("AI provider returned an invalid response");
  return parsed.data.choices[0].message.content;
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "INVALID_JSON", message: "Request body must be valid JSON." } }, { status: 400 });
  }

  const parsedBody = requestSchema.safeParse(body);
  if (!parsedBody.success) {
    return Response.json({
      error: { code: "VALIDATION_ERROR", message: "Enter a question of 1 to 600 characters." },
    }, { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (type: string, value: Record<string, unknown>) =>
        controller.enqueue(encoder.encode(event(type, value)));

      let answer: string;
      let mode: "demo" | "live" = "live";
      try {
        answer = await requestProviderAnswer(
          parsedBody.data.question,
          AbortSignal.any([request.signal, AbortSignal.timeout(20_000)]),
        ) ?? "";
        if (!answer) {
          mode = "demo";
          answer = answerFromDemoData(parsedBody.data.question);
        }
      } catch (error) {
        if (request.signal.aborted) {
          controller.close();
          return;
        }
        mode = "demo";
        answer = answerFromDemoData(parsedBody.data.question);
        console.warn("WorkSphere AI provider unavailable; using demo response.", {
          reason: error instanceof Error ? error.message : "Unknown provider error",
        });
      }

      try {
        for (const chunk of splitIntoChunks(answer)) {
          if (request.signal.aborted) break;
          emit("delta", { text: chunk });
          await new Promise((resolve) => setTimeout(resolve, 24));
        }
        if (!request.signal.aborted) {
          emit("done", { sources: assistantSources, mode });
        }
        controller.close();
      } catch (error) {
        if (request.signal.aborted) {
          controller.close();
          return;
        }
        console.error("WorkSphere AI stream failed.", error);
        controller.error(error);
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
