import { describe, expect, test } from 'vitest';
import { testModeLlm } from '../src/test-mode';
import type { LlmClient } from '../src/llm/gemini';
import { LlmCallError } from '../src/llm/gemini';
import { formatTable, ruleOf, runSmoke } from './smoke-llm';

let clock = 0;
const now = () => (clock += 10);

describe('ruleOf', () => {
  test.each([
    ['Response is not valid JSON', 'json'],
    ['shots.0.action: Too small', 'schema'],
    ['Shot 3: Duration 8 s; allowed 2–6', 'duration'],
    ['Shot 4: Unknown character "bob"', 'characters'],
    ['Shot 6: 18 words; maximum 15', 'words'],
    ['Shot 2: Speaker "maya" is not in this shot\'s characters', 'speaker'],
  ])('%s → %s', (error, rule) => expect(ruleOf(error)).toBe(rule));
});

describe('runSmoke', () => {
  test('runs the scene N times in a row and records attempts, tokens and time', async () => {
    const rows = await runSmoke(testModeLlm, 5, now);

    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.ok && row.attempt === 1 && row.rules.length === 0)).toBe(true);
    expect(rows.map((row) => row.run)).toEqual([1, 2, 3, 4, 5]);
  });

  test('counts the issues of corrected attempts by rule and reports the successful attempt', async () => {
    let call = 0;

    const llm: LlmClient = async (system, messages) => {
      call++;

      if (call === 1) {
        const good = JSON.parse((await testModeLlm(system, messages)).text);

        good.shots[0].duration = 9;

        return { text: JSON.stringify(good), tokens: 100 };
      }

      const reply = await testModeLlm(system, messages);

      return { ...reply, tokens: 150 };
    };

    const [row] = await runSmoke(llm, 1, now);

    expect(row).toMatchObject({ ok: true, attempt: 2, tokens: 250 });
    expect(row.rules).toEqual(['duration×1']);
  });

  test('a failed call is a failed run with the call reason', async () => {
    const llm: LlmClient = async () => {
      throw new LlmCallError('http', 'HTTP 429 Too Many Requests');
    };

    const [row] = await runSmoke(llm, 1, now);

    expect(row).toMatchObject({ ok: false, attempt: null });
    expect(row.rules).toEqual(['call×1']);
  });
});

test('formatTable prints a header and one line per run', () => {
  const text = formatTable([
    { run: 1, ok: true, attempt: 1, rules: [], tokens: 812, ms: 1500 },
    { run: 2, ok: false, attempt: null, rules: ['words×2'], tokens: null, ms: 900 },
  ]);

  const lines = text.split('\n');

  expect(lines[0]).toMatch(/run\s+result\s+attempt\s+issues\s+tokens\s+ms/);
  expect(lines[1]).toMatch(/1\s+ok\s+1\s+-\s+812\s+1500/);
  expect(lines[2]).toMatch(/2\s+fail\s+-\s+words×2\s+-\s+900/);
});
