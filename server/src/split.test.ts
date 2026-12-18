import { describe, expect, test } from 'vitest';
import { CHARACTERS, type LlmShot } from '@studio/shared';
import { LlmCallError, type LlmClient, type LlmMessage } from './llm/gemini';
import { splitScene } from './split';

const SHOT: LlmShot = {
  n: 1,
  duration: 4,
  characters: ['claire'],
  extras: [],
  action: 'Claire sits down',
  line: { speaker: 'claire', text: "You weren't supposed to find out like this." },
};
const reply = (shots: unknown, tokens = 100) => ({ text: JSON.stringify({ shots }), tokens });
const VALID = reply([SHOT], 812);
const TOO_LONG = reply([{ ...SHOT, duration: 7 }]);

/** Fake LLM: answers in order, records each conversation as it was at call time. */
function fakeLlm(answers: (ReturnType<typeof reply> | Error)[]) {
  const calls: LlmMessage[][] = [];
  const llm: LlmClient = async (_system, messages) => {
    calls.push(structuredClone(messages));
    const next = answers[calls.length - 1];
    if (!next) throw new Error('unexpected extra call');
    if (next instanceof Error) throw next;
    return next;
  };
  return { llm, calls };
}

let clock = 0;
const run = (llm: LlmClient, currents: number[] = []) =>
  splitScene(
    { llm, now: () => (clock += 5) },
    { sceneText: 'INT. ROOFTOP', characters: CHARACTERS },
    (_attempts, current) => currents.push(current),
  );

describe('splitScene', () => {
  test('a valid first answer is accepted with one attempt and its tokens', async () => {
    const { llm } = fakeLlm([VALID]);
    const result = await run(llm);
    expect(result).toMatchObject({ ok: true, shots: [SHOT] });
    expect(result.attempts).toEqual([{ n: 1, errors: [], tokens: 812, ms: 5 }]);
  });

  test('an invalid answer goes back to the model with its errors, then succeeds', async () => {
    const { llm, calls } = fakeLlm([TOO_LONG, VALID]);
    const currents: number[] = [];
    const result = await run(llm, currents);

    expect(result.ok).toBe(true);
    expect(result.attempts).toHaveLength(2);
    expect(currents).toEqual([1, 2]);
    const second = calls[1];
    expect(second.some((m) => m.role === 'model' && m.text === TOO_LONG.text)).toBe(true);
    expect(second.at(-1)?.text).toContain('Duration 7 s; allowed 2–6');
  });

  test('three invalid answers fail with the last issues and no fourth call', async () => {
    const { llm, calls } = fakeLlm([TOO_LONG, TOO_LONG, TOO_LONG]);
    const result = await run(llm);

    expect(result.ok).toBe(false);
    expect(result.attempts).toHaveLength(3);
    expect(result.attempts[2].errors).toEqual(['Shot 1: Duration 7 s; allowed 2–6']);
    expect(calls).toHaveLength(3);
  });

  test('a non-JSON answer is an attempt with a form error and the loop continues', async () => {
    const { llm } = fakeLlm([{ text: 'Sure! Here are the shots…', tokens: 20 }, VALID]);
    const result = await run(llm);

    expect(result.ok).toBe(true);
    expect(result.attempts[0].errors).toEqual(['Response is not valid JSON']);
  });

  test('a wrong JSON shape is an attempt with schema errors', async () => {
    const { llm } = fakeLlm([reply([{ ...SHOT, duration: '4' }]), VALID]);
    const result = await run(llm);
    expect(result.attempts[0].errors[0]).toMatch(/^shots\.0\.duration: /);
  });

  test('an LLM call failure stops at once, is recorded, and is not retried', async () => {
    const { llm, calls } = fakeLlm([new LlmCallError('timeout', 'timeout after 30 s')]);
    const result = await run(llm);

    expect(result).toMatchObject({ ok: false, failure: 'LLM call failed: timeout after 30 s' });
    expect(result.attempts).toEqual([
      { n: 1, errors: ['timeout after 30 s'], tokens: null, ms: 5 },
    ]);
    expect(calls).toHaveLength(1);
  });
});
