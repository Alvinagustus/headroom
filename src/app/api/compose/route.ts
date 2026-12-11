import { NextRequest } from "next/server";
import OpenAI from "openai";
import { z } from "zod/v4";
import {
  createParser,
  generateSystemPrompt,
  type LibrarySpec,
} from "@openuidev/lang-core";
import specJson from "../../../lib/library.spec.json";
import { HEADROOM_PROMPT_OPTIONS, LIB_VERSION } from "../../../lib/openuiSchemas.ts";
import { stripOpenUIEnvelope } from "../../../lib/openuiGuards.ts";
import { validateCompositionAst } from "../../../lib/openuiAst.ts";

export const runtime = "nodejs";

const RequestBodySchema = z.object({
  intent: z.string(),
  requestId: z.string().min(1).max(120),
  summary: z.object({
    currency: z.enum(["USD", "IDR"]),
    daysUntilPayday: z.number().int().min(0).max(365),
    status: z.enum(["SAFE", "TIGHT", "OVER_LIMIT"]),
    presetId: z.string().min(1).max(60),
    hasPurchase: z.boolean(),
    hasDelay: z.boolean(),
    bills: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          essential: z.boolean(),
        })
      )
      .max(30),
    subscriptions: z
      .array(
        z.object({
          id: z.string(),
          name: z.string(),
          lastUsedNote: z.string().optional(),
        })
      )
      .max(30),
  }),
});

// Best-effort in-memory sliding window per IP: 12/min, 80/hour
const ipBuckets = new Map<string, number[]>();
const ONE_MIN = 60_000;
const ONE_HOUR = 3_600_000;

function checkRateLimit(ip: string): { allowed: boolean; retryAfter: number } {
  const now = Date.now();
  const prev = (ipBuckets.get(ip) ?? []).filter((t) => now - t < ONE_HOUR);
  const lastMin = prev.filter((t) => now - t < ONE_MIN);

  if (lastMin.length >= 12) {
    const oldest = lastMin[0];
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((ONE_MIN - (now - oldest)) / 1000)),
    };
  }
  if (prev.length >= 80) {
    const oldest = prev[0];
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((ONE_HOUR - (now - oldest)) / 1000)),
    };
  }
  prev.push(now);
  ipBuckets.set(ip, prev);
  return { allowed: true, retryAfter: 0 };
}

function getProviderConfig() {
  const thesysKey = process.env.THESYS_API_KEY?.trim();
  const llmKey = process.env.LLM_API_KEY?.trim();
  const rawBase = process.env.LLM_BASE_URL?.trim();
  const isGateway =
    Boolean(thesysKey) || Boolean(rawBase?.includes("api.thesys.dev"));

  const apiKey = thesysKey || llmKey || "";
  const baseURL = isGateway
    ? "https://api.thesys.dev/v1"
    : rawBase || "https://api.openai.com/v1";
  const model = isGateway
    ? process.env.OPENUI_MODEL?.trim() || "google/gemini-3.6-flash-free"
    : process.env.LLM_MODEL?.trim() || "gpt-4o-mini";
  const maxTokens = Number(process.env.LLM_MAX_TOKENS || 700);

  return { isGateway, apiKey, baseURL, model, maxTokens };
}

const spec = specJson as unknown as LibrarySpec;
let cachedSystemPrompt: { key: string; text: string } | null = null;

function getSystemPrompt(isGateway: boolean): string {
  const cacheKey = `${LIB_VERSION}:${isGateway ? "cloud" : "direct"}`;
  if (cachedSystemPrompt?.key === cacheKey) return cachedSystemPrompt.text;

  const text = generateSystemPrompt({
    ...(isGateway ? { cloud: true } : {}),
    library: spec,
    promptOptions: HEADROOM_PROMPT_OPTIONS,
  });
  cachedSystemPrompt = { key: cacheKey, text };
  return text;
}

function buildUserMessage(
  intent: string,
  summary: z.infer<typeof RequestBodySchema>["summary"]
): string {
  return [
    `User intent: "${intent}"`,
    `Workspace context (NO amounts — compose components only):`,
    JSON.stringify(summary),
  ].join("\n");
}

function sseLine(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export async function POST(req: NextRequest) {
  const cfg = getProviderConfig();
  if (!cfg.apiKey) {
    return Response.json(
      {
        kind: "infra",
        message: "Server missing THESYS_API_KEY or LLM_API_KEY.",
      },
      { status: 500 }
    );
  }

  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1";

  const bypassHeader = req.headers.get("x-headroom-eval");
  const isEvalBypass =
    process.env.NODE_ENV !== "production" && bypassHeader === "local-eval";

  if (!isEvalBypass) {
    const rl = checkRateLimit(ip);
    if (!rl.allowed) {
      return Response.json(
        { kind: "rate_limited", retryAfter: rl.retryAfter },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfter) },
        }
      );
    }
  }

  let bodyRaw: unknown;
  try {
    bodyRaw = await req.json();
  } catch {
    return Response.json(
      { kind: "invalid", message: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const parsedBody = RequestBodySchema.safeParse(bodyRaw);
  if (!parsedBody.success) {
    return Response.json(
      { kind: "invalid", message: "Request body failed schema validation." },
      { status: 400 }
    );
  }

  const trimmedIntent = parsedBody.data.intent.trim();
  if (trimmedIntent.length < 3 || trimmedIntent.length > 240) {
    return Response.json(
      {
        kind: "invalid",
        message: "Intent must be between 3 and 240 characters.",
      },
      { status: 400 }
    );
  }

  const { summary } = parsedBody.data;
  const signature = [
    LIB_VERSION,
    summary.currency,
    summary.presetId,
    summary.status,
    summary.hasPurchase ? "purchase" : "none",
  ].join("|");

  const systemPrompt = getSystemPrompt(cfg.isGateway);
  const userMessage = buildUserMessage(trimmedIntent, summary);
  const client = new OpenAI({ apiKey: cfg.apiKey, baseURL: cfg.baseURL });
  if (!spec.schema) {
    return Response.json(
      { kind: "infra", message: "Library spec is missing JSON schema." },
      { status: 500 }
    );
  }
  const parser = createParser(spec.schema, spec.root);
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const abortController = new AbortController();
      const timeout = setTimeout(() => abortController.abort(), 20_000);
      req.signal.addEventListener("abort", () => abortController.abort());

      const runCompletion = async (
        messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
        emitDeltas: boolean
      ) => {
        const completion = await client.chat.completions.create(
          {
            model: cfg.model,
            temperature: 0,
            max_tokens: cfg.maxTokens,
            stream: true,
            messages,
          },
          { signal: abortController.signal }
        );

        let full = "";
        for await (const chunk of completion) {
          const delta = chunk.choices[0]?.delta?.content ?? "";
          if (delta) {
            full += delta;
            if (emitDeltas) {
              controller.enqueue(encoder.encode(sseLine("delta", { text: delta })));
            }
          }
        }
        return full;
      };

      try {
        const baseMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
          { role: "system", content: systemPrompt },
          { role: "user", content: userMessage },
        ];

        const firstRaw = await runCompletion(baseMessages, true);
        if (!firstRaw.trim()) {
          controller.enqueue(
            encoder.encode(
              sseLine("error", {
                kind: "infra",
                status: 502,
                message: "Empty response from model provider.",
              })
            )
          );
          controller.close();
          return;
        }

        const firstClean = stripOpenUIEnvelope(firstRaw);
        const firstParsed = parser.parse(firstClean);
        const firstCheck = validateCompositionAst(firstParsed, firstClean, summary);

        if (firstCheck.ok) {
          controller.enqueue(
            encoder.encode(
              sseLine("done", {
                ok: true,
                lang: firstClean,
                signature,
                fingerprint: firstCheck.fingerprint,
                blocks: firstCheck.contentBlocks.length,
              })
            )
          );
          controller.close();
          return;
        }

        // Single repair attempt
        const repairMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
          ...baseMessages,
          { role: "assistant", content: firstClean },
          {
            role: "user",
            content: `Your OpenUI Lang program had validation errors:\n- ${firstCheck.errors.join(
              "\n- "
            )}\nOutput ONLY a corrected OpenUI Lang program fixing every error above. No prose, no numbers.`,
          },
        ];

        const repairedRaw = await runCompletion(repairMessages, false);
        if (!repairedRaw.trim()) {
          controller.enqueue(
            encoder.encode(
              sseLine("error", {
                kind: "infra",
                status: 502,
                message: "Empty repair response from model provider.",
              })
            )
          );
          controller.close();
          return;
        }

        const repairedClean = stripOpenUIEnvelope(repairedRaw);
        const repairedParsed = parser.parse(repairedClean);
        const repairedCheck = validateCompositionAst(
          repairedParsed,
          repairedClean,
          summary
        );

        if (repairedCheck.ok) {
          controller.enqueue(
            encoder.encode(
              sseLine("done", {
                ok: true,
                lang: repairedClean,
                signature,
                fingerprint: repairedCheck.fingerprint,
                blocks: repairedCheck.contentBlocks.length,
                repaired: true,
              })
            )
          );
          controller.close();
          return;
        }

        controller.enqueue(
          encoder.encode(
            sseLine("error", {
              kind: "composition",
              message: `Composition invalid after repair: ${repairedCheck.errors.join("; ")}`,
            })
          )
        );
        controller.close();
      } catch (err: unknown) {
        const status =
          typeof err === "object" && err !== null && "status" in err
            ? Number((err as { status?: unknown }).status)
            : 502;
        const message =
          err instanceof Error ? err.message : "Upstream composition failed.";
        controller.enqueue(
          encoder.encode(
            sseLine("error", {
              kind: "infra",
              status,
              message,
            })
          )
        );
        controller.close();
      } finally {
        clearTimeout(timeout);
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
