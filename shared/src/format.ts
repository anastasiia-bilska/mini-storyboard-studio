import type { Attempt } from './types';

export const STALE_DRAFT_MESSAGE = 'Shot changed since this draft';
// A split's failure after every attempt was rejected; the board shows the attempts for it.
export const VALIDATION_FAILED = 'Validation failed';

export const MAX_SPLIT_ATTEMPTS = 3; // first call + 2 corrections (ADR-014)

export function formatAttemptSummary(attempts: Attempt[]): string {
  const last = attempts[attempts.length - 1];
  const tokens = attempts.reduce((sum, attempt) => sum + (attempt.tokens ?? 0), 0);
  const fixed = attempts.slice(0, -1).reduce((sum, attempt) => sum + attempt.errors.length, 0);
  const parts = [`Split on attempt ${last.n} of ${MAX_SPLIT_ATTEMPTS}`];

  if (fixed > 0) parts.push(`${fixed} ${fixed === 1 ? 'issue' : 'issues'} fixed`);
  if (attempts.some((attempt) => attempt.tokens !== null)) parts.push(`${tokens} tokens`);

  return parts.join(' · ');
}
