import { z } from 'zod';
import { LlmResponseSchema } from '@studio/shared';

export type LlmMessage = { role: 'user' | 'model'; text: string };
export type LlmReply = { text: string; tokens: number | null };
/** One function per provider (ADR-013): swapped for a fake in tests and in e2e mode. */
export type LlmClient = (system: string, messages: LlmMessage[]) => Promise<LlmReply>;

/** A failed call, not a bad answer: not a correction attempt, never retried (ADR-007, ADR-014). */
export class LlmCallError extends Error {
  constructor(
    readonly reason: 'timeout' | 'network' | 'http',
    message: string,
  ) {
    super(message);
  }
}

// `io: 'input'` keeps defaulted fields (extras) optional for the model.
const RESPONSE_SCHEMA = z.toJSONSchema(LlmResponseSchema, { io: 'input' });

export function createGeminiClient(opts: {
  apiKey: string;
  model: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}): LlmClient {
  const { apiKey, model, timeoutMs = 30_000, fetch: doFetch = fetch } = opts;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  return async (system, messages) => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        // Reject first: abort() makes fetch reject too, and the timeout must win the race.
        reject(new LlmCallError('timeout', `timeout after ${timeoutMs / 1000} s`));
        controller.abort();
      }, timeoutMs);
    });
    const request = doFetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: RESPONSE_SCHEMA,
        },
      }),
    });

    try {
      const res = await Promise.race([request, timeout]).catch((err) => {
        if (err instanceof LlmCallError) throw err;
        throw new LlmCallError('network', `network error: ${(err as Error).message}`);
      });
      if (!res.ok) throw new LlmCallError('http', `HTTP ${res.status} ${res.statusText}`.trim());
      const body = (await Promise.race([res.json(), timeout])) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        usageMetadata?: { totalTokenCount?: number };
      };
      const text = (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('');
      return { text, tokens: body.usageMetadata?.totalTokenCount ?? null };
    } finally {
      clearTimeout(timer);
    }
  };
}
