import { describe, expect, test } from 'vitest';
import { createGeminiClient, LlmCallError } from './gemini';

const KEY = 'test-key-123';

type Call = { url: string; init: RequestInit };

const okResponse = () =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: '{"shots":' }, { text: '[]}' }] } }],
      usageMetadata: { totalTokenCount: 812 },
    }),
    { status: 200 },
  );

function client(
  fetchImpl: (url: string, init: RequestInit) => Promise<Response>,
  timeoutMs?: number,
) {
  const calls: Call[] = [];

  const fetch = ((url: string, init: RequestInit) => {
    calls.push({ url, init });

    return fetchImpl(url, init);
  }) as typeof globalThis.fetch;

  return {
    llm: createGeminiClient({ apiKey: KEY, model: 'gemini-test', timeoutMs, fetch }),
    calls,
  };
}

describe('createGeminiClient', () => {
  test('posts to the model endpoint in JSON mode and returns text and tokens', async () => {
    const { llm, calls } = client(async () => okResponse());
    const reply = await llm('system', [{ role: 'user', text: 'scene' }]);

    expect(reply).toEqual({ text: '{"shots":[]}', tokens: 812 });
    expect(calls[0].url).toContain('/models/gemini-test:generateContent');
    expect(String(calls[0].init.body)).toContain('"responseMimeType":"application/json"');
  });

  test('sends the key only in the x-goog-api-key header', async () => {
    const { llm, calls } = client(async () => okResponse());

    await llm('system', [{ role: 'user', text: 'scene' }]);

    expect(new Headers(calls[0].init.headers).get('x-goog-api-key')).toBe(KEY);
    expect(calls[0].url).not.toContain(KEY);
    expect(String(calls[0].init.body)).not.toContain(KEY);
  });

  test('a call that never finishes fails with reason timeout', async () => {
    const { llm } = client(() => new Promise<Response>(() => {}), 10);
    const err = await llm('system', []).catch((error) => error);

    expect(err).toBeInstanceOf(LlmCallError);
    expect(err.reason).toBe('timeout');
  });

  test('a fetch that rejects on abort still reports timeout, with no unhandled rejection', async () => {
    const { llm } = client(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) =>
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('aborted', 'AbortError')),
          ),
        ),
      10,
    );

    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);

    process.on('unhandledRejection', onUnhandled);

    try {
      expect(await llm('system', []).catch((error) => error)).toMatchObject({ reason: 'timeout' });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  test('HTTP 429 fails with reason http and the status in the message', async () => {
    const { llm } = client(
      async () => new Response('{}', { status: 429, statusText: 'Too Many Requests' }),
    );

    const err = await llm('system', []).catch((error) => error);

    expect(err).toMatchObject({ reason: 'http' });
    expect(err.message).toContain('429');
    expect(err.message).not.toContain(KEY);
  });

  test("an HTTP error carries the provider's own message", async () => {
    const body = JSON.stringify({ error: { code: 400, message: 'API key not valid.' } });
    const { llm } = client(async () => new Response(body, { status: 400 }));
    const err = await llm('system', []).catch((error) => error);

    expect(err).toMatchObject({ reason: 'http' });
    expect(err.message).toBe('HTTP 400: API key not valid.');
  });

  test('a 200 that is not JSON fails as a call, not as a SyntaxError', async () => {
    const { llm } = client(async () => new Response('<html>proxy</html>', { status: 200 }));
    const err = await llm('system', []).catch((error) => error);

    expect(err).toBeInstanceOf(LlmCallError);
    expect(err).toMatchObject({ reason: 'response', message: 'response is not JSON' });
  });

  test.each([
    [{ candidates: [{ finishReason: 'SAFETY', content: { parts: [] } }] }, 'SAFETY'],
    [
      { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"sh' }] } }] },
      'MAX_TOKENS',
    ],
    [{ promptFeedback: { blockReason: 'OTHER' } }, 'OTHER'],
    [{ candidates: [{ finishReason: 'STOP', content: { parts: [] } }] }, 'empty'],
  ])('a blocked, cut off or empty answer fails as a call (%#)', async (body, why) => {
    const { llm } = client(async () => new Response(JSON.stringify(body), { status: 200 }));
    const err = await llm('system', []).catch((error) => error);

    expect(err).toBeInstanceOf(LlmCallError);
    expect(err).toMatchObject({ reason: 'response', message: `no usable answer: ${why}` });
  });

  test('a body that breaks off while reading fails with reason network', async () => {
    const broken = new ReadableStream({
      start: (controller) => controller.error(new TypeError('terminated')),
    });

    const { llm } = client(async () => new Response(broken, { status: 200 }));

    expect(await llm('system', []).catch((error) => error)).toMatchObject({ reason: 'network' });
  });

  test('a network failure fails with reason network', async () => {
    const { llm } = client(async () => {
      throw new TypeError('fetch failed');
    });

    expect(await llm('system', []).catch((error) => error)).toMatchObject({ reason: 'network' });
  });
});
