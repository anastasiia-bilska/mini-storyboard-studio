import { describe, expect, test } from 'vitest';
import type { Attempt } from '@studio/shared';
import type { SplitOutcome } from './db';
import { formatSummaries, summarizeSplits } from './stats';

const attempt = (errors: string[], tokens: number | null = 100, ms = 1000): Attempt => ({
  n: 1,
  errors,
  tokens,
  ms,
});

const outcome = (over: Partial<SplitOutcome> = {}): SplitOutcome => ({
  status: 'done',
  failure: null,
  attempts: [attempt([])],
  model: 'flash-lite',
  promptVersion: 'aaaa1111',
  shots: 9,
  editedShots: 0,
  ...over,
});

const WORDS_ERROR = 'Shot 2: 18 words; maximum 15';
const DURATION_ERROR = 'Shot 1: Duration 8 s; allowed 2–6';

describe('summarizeSplits', () => {
  test('groups by model and prompt version in the order they first appear', () => {
    const summaries = summarizeSplits([
      outcome({ model: null, promptVersion: null }),
      outcome({ promptVersion: 'bbbb2222' }),
      outcome({ model: null, promptVersion: null }),
    ]);

    expect(
      summaries.map((summary) => [summary.model, summary.promptVersion, summary.splits]),
    ).toEqual([
      [null, null, 2],
      ['flash-lite', 'bbbb2222', 1],
    ]);
  });

  test('counts success, first pass, attempts and issues by rule', () => {
    const [summary] = summarizeSplits([
      outcome(),
      outcome({ attempts: [attempt([WORDS_ERROR, WORDS_ERROR]), attempt([])] }),
      outcome({
        status: 'failed',
        failure: 'Validation failed',
        shots: 0,
        attempts: [attempt([WORDS_ERROR]), attempt([DURATION_ERROR]), attempt([WORDS_ERROR])],
      }),
    ]);

    expect(summary).toMatchObject({ splits: 3, succeeded: 2, firstPass: 1, attempts: 6 });
    expect(summary.issues).toEqual({ words: 4, duration: 1 });
  });

  test('a call failure, a restart or a crash is infrastructure: counted apart, not in the rates', () => {
    const [summary] = summarizeSplits([
      outcome(),
      outcome({
        status: 'failed',
        failure: 'LLM call failed: HTTP 429',
        attempts: [attempt(['HTTP 429'], null)],
      }),
      outcome({ status: 'failed', failure: 'Interrupted by server restart', attempts: [] }),
      outcome({ status: 'failed', failure: 'Split failed unexpectedly — try again' }),
    ]);

    expect(summary).toMatchObject({ splits: 1, succeeded: 1, infraFailures: 3, attempts: 1 });
    expect(summary.issues).toEqual({});
  });

  test('tokens and time are per split, as nearest-rank p50 and p95; unknown tokens are left out', () => {
    const [summary] = summarizeSplits([
      outcome({ attempts: [attempt([WORDS_ERROR], 100, 1000), attempt([], 150, 2000)] }),
      outcome({ attempts: [attempt([], 400, 4000)] }),
      outcome({ attempts: [attempt([], null, 500)] }),
    ]);

    expect(summary.tokens).toEqual({ p50: 250, p95: 400 });
    expect(summary.ms).toEqual({ p50: 3000, p95: 4000 });
  });

  test('edited shots come from successful splits only', () => {
    const [summary] = summarizeSplits([
      outcome({ shots: 8, editedShots: 2 }),
      outcome({ shots: 4, editedShots: 1 }),
      outcome({ status: 'failed', failure: 'Validation failed', shots: 0 }),
    ]);

    expect(summary).toMatchObject({ shots: 12, editedShots: 3 });
  });
});

describe('formatSummaries', () => {
  test('prints a header and one row per model and prompt', () => {
    const text = formatSummaries(
      summarizeSplits([
        outcome({ shots: 8, editedShots: 2 }),
        outcome({ attempts: [attempt([WORDS_ERROR], 100, 1000), attempt([], 150, 2000)] }),
        outcome({ model: null, promptVersion: null, shots: 0 }),
      ]),
    );

    const [header, tracked, untracked] = text.split('\n');

    expect(header).toMatch(/model · prompt\s+splits\s+success\s+1st pass\s+attempts/);
    expect(tracked).toMatch(/flash-lite · aaaa1111\s+2\s+100% 2\/2\s+50% 1\/2\s+1\.50/);
    expect(tracked).toMatch(/words×1/);
    expect(tracked).toMatch(/12% 2\/17/);
    expect(untracked).toMatch(/^before tracking\s+1/);
  });

  test('a long label keeps a gap before the next column', () => {
    const text = formatSummaries(
      summarizeSplits([outcome({ model: 'gemini-3.5-flash-lite-preview-long-name' })]),
    );

    expect(text.split('\n')[1]).toMatch(
      /^gemini-3\.5-flash-lite-preview-long-name · aaaa1111\s{2,}1\s/,
    );
  });

  test('says so when there is nothing to report', () => {
    expect(formatSummaries([])).toBe('No finished splits yet.');
  });
});
