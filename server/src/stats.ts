// Split analytics (ADR-033): how often the model gets the shots right, what it gets wrong, what
// it costs and how much Anya edits afterwards. Pure: the rows come from db.listSplitOutcomes()
// or from an eval run.
import { VALIDATION_FAILED, issueRule, type IssueRule } from '@studio/shared';
import type { SplitOutcome } from './db';

type Percentiles = { p50: number | null; p95: number | null };

export type SplitSummary = {
  model: string | null;
  promptVersion: string | null;
  /** Splits the model decided: done, or failed after the last correction. */
  splits: number;
  succeeded: number;
  /** Valid on the first call, no correction needed. */
  firstPass: number;
  attempts: number;
  /** Failed call, server restart or crash: not the model's answer, so not in the rates. */
  infraFailures: number;
  issues: Partial<Record<IssueRule, number>>;
  tokens: Percentiles;
  ms: Percentiles;
  /** Shots of successful splits, and how many of them Anya edited since. */
  shots: number;
  editedShots: number;
};

const UNTRACKED_LABEL = 'before tracking';

const COLUMN_TITLES = [
  'model · prompt',
  'splits',
  'success',
  '1st pass',
  'attempts',
  'infra fail',
  'issues',
  'tokens p50/p95',
  's p50/p95',
  'edited',
];

/** Two spaces after the widest cell of each column, so a long value never touches the next one. */
const COLUMN_GAP = 2;

/** The model's own result counts; everything else is infrastructure. */
const isModelOutcome = (outcome: SplitOutcome): boolean =>
  outcome.status === 'done' || outcome.failure === VALIDATION_FAILED;

export function summarizeSplits(outcomes: SplitOutcome[]): SplitSummary[] {
  const groups = new Map<string, SplitOutcome[]>();

  for (const outcome of outcomes) {
    const key = `${outcome.model} ${outcome.promptVersion}`;

    groups.set(key, [...(groups.get(key) ?? []), outcome]);
  }

  return [...groups.values()].map((group) => summarizeGroup(group));
}

function summarizeGroup(group: SplitOutcome[]): SplitSummary {
  const modelOutcomes = group.filter(isModelOutcome);
  const succeeded = modelOutcomes.filter((outcome) => outcome.status === 'done');
  const issues: Partial<Record<IssueRule, number>> = {};

  for (const outcome of modelOutcomes) {
    for (const error of outcome.attempts.flatMap((attempt) => attempt.errors)) {
      const rule = issueRule(error);

      issues[rule] = (issues[rule] ?? 0) + 1;
    }
  }

  const tokensPerSplit = modelOutcomes.flatMap((outcome) => {
    const known = outcome.attempts.filter((attempt) => attempt.tokens !== null);

    if (known.length === 0) return [];

    return [known.reduce((sum, attempt) => sum + (attempt.tokens ?? 0), 0)];
  });

  const msPerSplit = modelOutcomes.map((outcome) =>
    outcome.attempts.reduce((sum, attempt) => sum + attempt.ms, 0),
  );

  return {
    model: group[0].model,
    promptVersion: group[0].promptVersion,
    splits: modelOutcomes.length,
    succeeded: succeeded.length,
    firstPass: succeeded.filter((outcome) => outcome.attempts.length === 1).length,
    attempts: modelOutcomes.reduce((sum, outcome) => sum + outcome.attempts.length, 0),
    infraFailures: group.length - modelOutcomes.length,
    issues,
    tokens: percentiles(tokensPerSplit),
    ms: percentiles(msPerSplit),
    shots: succeeded.reduce((sum, outcome) => sum + outcome.shots, 0),
    editedShots: succeeded.reduce((sum, outcome) => sum + outcome.editedShots, 0),
  };
}

/** Nearest rank: the value below which the share of values falls, taken from the values. */
function percentiles(values: number[]): Percentiles {
  if (values.length === 0) return { p50: null, p95: null };

  const sorted = [...values].sort((left, right) => left - right);
  const at = (share: number) => sorted[Math.ceil(share * sorted.length) - 1];

  return { p50: at(0.5), p95: at(0.95) };
}

export function formatSummaries(summaries: SplitSummary[]): string {
  if (summaries.length === 0) return 'No finished splits yet.';

  const rows = summaries.map((summary) => [
    groupLabel(summary),
    String(summary.splits),
    share(summary.succeeded, summary.splits),
    share(summary.firstPass, summary.splits),
    summary.splits === 0 ? '-' : (summary.attempts / summary.splits).toFixed(2),
    String(summary.infraFailures),
    formatIssues(summary.issues),
    pair(summary.tokens, (tokens) => String(tokens)),
    pair(summary.ms, (ms) => (ms / 1000).toFixed(1)),
    share(summary.editedShots, summary.shots),
  ]);

  return formatTable(COLUMN_TITLES, rows);
}

export function formatTable(titles: string[], rows: string[][]): string {
  const lines = [titles, ...rows];

  const widths = titles.map(
    (_title, column) => Math.max(...lines.map((cells) => cells[column].length)) + COLUMN_GAP,
  );

  return lines
    .map((cells) =>
      cells
        .map((cell, column) => cell.padEnd(widths[column]))
        .join('')
        .trimEnd(),
    )
    .join('\n');
}

function groupLabel(summary: SplitSummary): string {
  if (summary.model === null && summary.promptVersion === null) return UNTRACKED_LABEL;

  return `${summary.model ?? '?'} · ${summary.promptVersion ?? '?'}`;
}

function share(part: number, whole: number): string {
  if (whole === 0) return '-';

  return `${Math.round((part / whole) * 100)}% ${part}/${whole}`;
}

function formatIssues(issues: SplitSummary['issues']): string {
  const entries = Object.entries(issues).sort(([, left], [, right]) => right - left);

  if (entries.length === 0) return '-';

  return entries.map(([rule, count]) => `${rule}×${count}`).join(' ');
}

function pair(values: Percentiles, format: (value: number) => string): string {
  if (values.p50 === null || values.p95 === null) return '-';

  return `${format(values.p50)}/${format(values.p95)}`;
}
