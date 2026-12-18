import { z } from 'zod';
import { LlmResponseSchema } from '@studio/shared';

export type LlmMessage = { role: 'user' | 'model'; text: string };
export type LlmReply = { text: string; tokens: number | null };
/** One function per provider (ADR-013): swapped for a fake in tests and in e2e mode. */
export type LlmClient = (system: string, messages: LlmMessage[]) => Promise<LlmReply>;

/** A failed call, not a bad answer: not a correction attempt, never retried (ADR-007, ADR-014). */
export class LlmCallError extends Error {
  constructor(
    readonly reason: 'timeout' | 'network' | 'http' | 'response',
    message: string,
  ) {
    super(message);
  }
}

type GeminiBody = {
  candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { totalTokenCount?: number };
  error?: { message?: string };
};

// `io: 'input'` keeps defaulted fields (extras) optional for the model.
export const RESPONSE_SCHEMA = z.toJSONSchema(LlmResponseSchema, { io: 'input' });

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

    const timeout = new Promise<never>((_resolve, reject) => {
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
        contents: messages.map((message) => ({
          role: message.role,
          parts: [{ text: message.text }],
        })),
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: RESPONSE_SCHEMA,
        },
      }),
    });

    try {
      const asCallError = (err: unknown): never => {
        if (err instanceof LlmCallError) throw err;
        throw new LlmCallError('network', `network error: ${(err as Error).message}`);
      };

      const res = await Promise.race([request, timeout]).catch(asCallError);
      const raw = await Promise.race([res.text(), timeout]).catch(asCallError);
      let body: GeminiBody;

      try {
        body = JSON.parse(raw) as GeminiBody;
      } catch {
        if (!res.ok) throw new LlmCallError('http', `HTTP ${res.status} ${res.statusText}`.trim());
        throw new LlmCallError('response', 'response is not JSON');
      }

      if (!res.ok) {
        const detail = body.error?.message ?? res.statusText;

        throw new LlmCallError('http', `HTTP ${res.status}${detail ? `: ${detail}` : ''}`);
      }

      // Blocked, cut off or empty: no answer to correct, so a failed call, not an attempt.
      const candidate = body.candidates?.[0];
      const text = (candidate?.content?.parts ?? []).map((part) => part.text ?? '').join('');
      const stop = candidate?.finishReason ?? 'STOP';

      if (!candidate || stop !== 'STOP' || !text) {
        const why = body.promptFeedback?.blockReason ?? (stop !== 'STOP' ? stop : 'empty');

        throw new LlmCallError('response', `no usable answer: ${why}`);
      }

      return { text, tokens: body.usageMetadata?.totalTokenCount ?? null };
    } finally {
      clearTimeout(timer);
    }
  };
}
