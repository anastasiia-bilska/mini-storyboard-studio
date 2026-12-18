// The LLM eval (ADR-033): every scene of the eval set, several times, through the real split
// (prompt, validator, correction loop). Prints a row per case and the same summary as `npm run
// stats`, keyed by model and prompt version, so two prompts can be compared on the same scenes.
// Usage: npm run eval:llm  (needs GEMINI_API_KEY in .env; costs real quota, up to 54 requests)
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHARACTERS } from '@studio/shared';
import type { SplitOutcome } from '../src/db';
import { createGeminiClient, type LlmClient } from '../src/llm/gemini';
import { PROMPT_VERSION } from '../src/llm/prompt';
import { splitScene } from '../src/split';
import { formatSummaries, formatTable, summarizeSplits } from '../src/stats';
import { EVAL_CASES, type EvalCase } from './eval-cases';

export type EvalRun = { caseName: string; outcome: SplitOutcome; checkFailures: string[] };

type EvalDeps = { llm: LlmClient; now: () => number; sleep: (ms: number) => Promise<unknown> };

const RUNS_PER_CASE = 3;

/**
 * ~13 calls a minute under the free tier's ~15 (ADR-018). The pause comes after a split, not
 * between its calls, so the measured time of a split stays the model's own.
 */
const CALL_INTERVAL_MS = 4500;

const CASE_TITLES = ['case', 'ok', '1st pass', 'checks', 'problems'];

/** A provider error can be a page long: the table keeps its first clause. */
const MAX_REASON_LENGTH = 80;

export async function runEval(
  deps: EvalDeps,
  cases: EvalCase[],
  runsPerCase: number,
  source: { model: string; promptVersion: string },
): Promise<EvalRun[]> {
  const runs: EvalRun[] = [];
  const total = cases.length * runsPerCase;

  for (const evalCase of cases) {
    for (let run = 1; run <= runsPerCase; run++) {
      const result = await splitScene(
        { llm: deps.llm, now: deps.now },
        { sceneText: evalCase.scene, characters: CHARACTERS },
        () => {},
      );

      const checkFailures = result.ok
        ? evalCase.checks.flatMap((check) => check(result.shots) ?? [])
        : [];

      runs.push({
        caseName: evalCase.name,
        // No shots are kept: nobody edits an eval split, so the edited column stays empty.
        outcome: {
          status: result.ok ? 'done' : 'failed',
          failure: result.ok ? null : result.failure,
          attempts: result.attempts,
          ...source,
          shots: 0,
          editedShots: 0,
        },
        checkFailures,
      });

      if (runs.length < total) await deps.sleep(result.attempts.length * CALL_INTERVAL_MS);
    }
  }

  return runs;
}

export function formatCaseTable(runs: EvalRun[]): string {
  const caseNames = [...new Set(runs.map((run) => run.caseName))];

  const rows = caseNames.map((caseName) => {
    const caseRuns = runs.filter((run) => run.caseName === caseName);
    const succeeded = caseRuns.filter((run) => run.outcome.status === 'done');
    const firstPass = succeeded.filter((run) => run.outcome.attempts.length === 1);
    const clean = succeeded.filter((run) => run.checkFailures.length === 0);

    return [
      caseName,
      `${succeeded.length}/${caseRuns.length}`,
      `${firstPass.length}/${caseRuns.length}`,
      `${clean.length}/${succeeded.length}`,
      countFailures(caseRuns.flatMap((run) => problemsOf(run))),
    ];
  });

  return formatTable(CASE_TITLES, rows);
}

/** Why a split failed, or what its checks found. */
function problemsOf(run: EvalRun): string[] {
  if (run.outcome.failure !== null) return [shortReason(run.outcome.failure)];

  return run.checkFailures;
}

function shortReason(failure: string): string {
  const firstLine = failure.split('\n')[0];
  const clause = firstLine.split(',')[0].slice(0, MAX_REASON_LENGTH).trimEnd();

  if (clause === firstLine) return clause;

  return `${clause}…`;
}

function countFailures(failures: string[]): string {
  if (failures.length === 0) return '-';

  const counts = new Map<string, number>();

  for (const failure of failures) counts.set(failure, (counts.get(failure) ?? 0) + 1);

  return [...counts].map(([failure, count]) => `${failure} ×${count}`).join('; ');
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

  console.log(
    `Model ${model} · prompt ${PROMPT_VERSION} · ${EVAL_CASES.length} cases × ${RUNS_PER_CASE} runs\n`,
  );

  const runs = await runEval(
    { llm: createGeminiClient({ apiKey, model }), now: Date.now, sleep },
    EVAL_CASES,
    RUNS_PER_CASE,
    { model, promptVersion: PROMPT_VERSION },
  );

  console.log(formatCaseTable(runs));
  console.log('');
  console.log(formatSummaries(summarizeSplits(runs.map((run) => run.outcome))));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
