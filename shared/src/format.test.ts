import { describe, expect, test } from 'vitest';
import { formatAttemptSummary } from './format';
import type { Attempt } from './types';

const attempt = (attemptNumber: number, errors: string[], tokens: number | null): Attempt => ({
  n: attemptNumber,
  errors,
  tokens,
  ms: 100,
});

describe('formatAttemptSummary', () => {
  test('success on the first attempt shows tokens only', () => {
    expect(formatAttemptSummary([attempt(1, [], 812)])).toBe(
      'Split on attempt 1 of 3 · 812 tokens',
    );
  });

  test('success on a later attempt sums tokens and counts errors of earlier attempts as fixed', () => {
    const attempts = [
      attempt(1, ['Shot 2: Action is required', 'Shot 5: Too many words'], 700),
      attempt(2, [], 930),
    ];

    expect(formatAttemptSummary(attempts)).toBe(
      'Split on attempt 2 of 3 · 2 issues fixed · 1630 tokens',
    );
  });

  test('unknown token counts are skipped in the sum', () => {
    const attempts = [attempt(1, ['Response is not valid JSON'], null), attempt(2, [], 500)];

    expect(formatAttemptSummary(attempts)).toBe(
      'Split on attempt 2 of 3 · 1 issue fixed · 500 tokens',
    );
  });

  test('when no attempt reports tokens the tokens segment is left out', () => {
    expect(formatAttemptSummary([attempt(1, [], null)])).toBe('Split on attempt 1 of 3');
  });
});
