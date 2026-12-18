// Runs the TZ scene through the real Gemini client several times in a row (ADR-018).
// Usage: npm run smoke:llm  (needs GEMINI_API_KEY in .env; costs real quota)
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHARACTERS, EXAMPLE_SCENE } from '@studio/shared';
import { createGeminiClient, type LlmClient } from '../src/llm/gemini';
import { splitScene } from '../src/split';

export type Row = {
  run: number;
  ok: boolean;
  attempt: number | null; // attempt that produced valid shots
  rules: string[]; // e.g. 'words×2': issues the model had to fix, by rule
  tokens: number | null;
  ms: number;
};

export function ruleOf(error: string): string {
  if (error.startsWith('Response is not valid JSON')) return 'json';
  if (!error.startsWith('Shot ')) return 'schema';
  if (/Duration/.test(error)) return 'duration';
  if (/Unknown character/.test(error)) return 'characters';
  if (/words; maximum/.test(error)) return 'words';
  if (/is not in this shot's characters/.test(error)) return 'speaker';

  return 'other';
}

export async function runSmoke(llm: LlmClient, runs: number, now: () => number): Promise<Row[]> {
  const rows: Row[] = [];

  for (let run = 1; run <= runs; run++) {
    const started = now();

    const result = await splitScene(
      { llm, now },
      { sceneText: EXAMPLE_SCENE, characters: CHARACTERS },
      () => {},
    );

    const callFailed = !result.ok && result.failure.startsWith('LLM call failed');
    const counts = new Map<string, number>();

    for (const attempt of result.attempts) {
      for (const error of attempt.errors) {
        const rule = callFailed ? 'call' : ruleOf(error);

        counts.set(rule, (counts.get(rule) ?? 0) + 1);
      }
    }

    const known = result.attempts.filter((attempt) => attempt.tokens !== null);

    rows.push({
      run,
      ok: result.ok,
      attempt: result.ok ? result.attempts.length : null,
      rules: [...counts].map(([rule, count]) => `${rule}×${count}`),
      tokens: known.length ? known.reduce((sum, attempt) => sum + (attempt.tokens ?? 0), 0) : null,
      ms: now() - started,
    });
  }

  return rows;
}

export function formatTable(rows: Row[]): string {
  const cells = (row: [string, string, string, string, string, string]) =>
    row
      .map((cell, index) => cell.padEnd([4, 7, 8, 24, 8, 6][index]))
      .join('')
      .trimEnd();

  return [
    cells(['run', 'result', 'attempt', 'issues', 'tokens', 'ms']),
    ...rows.map((row) =>
      cells([
        String(row.run),
        row.ok ? 'ok' : 'fail',
        row.attempt === null ? '-' : String(row.attempt),
        row.rules.length ? row.rules.join(' ') : '-',
        row.tokens === null ? '-' : String(row.tokens),
        String(row.ms),
      ]),
    ),
  ].join('\n');
}

async function main() {
  try {
    process.loadEnvFile(resolve(fileURLToPath(new URL('../..', import.meta.url)), '.env'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    console.error(
      'GEMINI_API_KEY is not set. Add it to .env in the project root (see .env.example).',
    );

    process.exit(1);
  }

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  console.log(`Model ${model}, 5 runs of the example scene, one after another.\n`);
  const rows = await runSmoke(createGeminiClient({ apiKey, model }), 5, Date.now);

  console.log(formatTable(rows));
  process.exit(rows.every((row) => row.ok) ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
