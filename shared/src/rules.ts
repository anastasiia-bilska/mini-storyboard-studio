import type { LlmShot } from './schema';

export type Issue = { shot: number | null; field: string; message: string };

// Split on spaces (weren't, well-known = one word); a token with no letter or digit (—, ...) is not a word.
export const countWords = (text: string): number =>
  text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;

export const maxWords = (duration: number): number => Math.floor(duration * 2.5);

export type IssueRule =
  'json' | 'schema' | 'duration' | 'characters' | 'words' | 'speaker' | 'dialogue';

// Checked in this order; whatever matches none is a Zod issue, so the schema rule (ADR-033).
const RULE_PATTERNS: [IssueRule, RegExp][] = [
  ['json', /^Response is not valid JSON/],
  ['dialogue', /^Dialogue differs/],
  ['duration', /Duration .* allowed/],
  ['characters', /Unknown character/],
  ['words', /words; maximum/],
  ['speaker', /is not in this shot's characters/],
];

/** The rule a correction message sent to the model belongs to, for analytics (ADR-033). */
export function issueRule(error: string): IssueRule {
  const match = RULE_PATTERNS.find(([, pattern]) => pattern.test(error));

  return match ? match[0] : 'schema';
}

// Rules shared by the LLM check and Anya's manual edits (ADR-006).
function lineIssues(
  line: LlmShot['line'],
  duration: number,
  characters: string[],
  shot: number | null,
): Issue[] {
  if (!line) return [];
  const issues: Issue[] = [];
  const words = countWords(line.text);
  const max = maxWords(duration);

  if (words > max)
    issues.push({ shot, field: 'line.text', message: `${words} words; maximum ${max}` });

  if (!characters.includes(line.speaker)) {
    issues.push({
      shot,
      field: 'line.speaker',
      message: `Speaker "${line.speaker}" is not in this shot's characters`,
    });
  }

  return issues;
}

// Shots are numbered by position: the model's `n` can repeat or skip (the store renumbers too).
export function validateShots(shots: LlmShot[], characterIds: string[]): Issue[] {
  return shots.flatMap((llmShot, index) => {
    const shot = index + 1;
    const issues: Issue[] = [];

    if (llmShot.duration < 2 || llmShot.duration > 6) {
      issues.push({
        shot,
        field: 'duration',
        message: `Duration ${llmShot.duration} s; allowed 2–6`,
      });
    }

    for (const id of llmShot.characters) {
      if (!characterIds.includes(id))
        issues.push({ shot, field: 'characters', message: `Unknown character "${id}"` });
    }

    return [...issues, ...lineIssues(llmShot.line, llmShot.duration, llmShot.characters, shot)];
  });
}

export function validateShotEdit(
  edit: { action: string; line: LlmShot['line'] },
  shot: { duration: number; characters: string[] },
): Issue[] {
  // The schema also rejects an empty line, but with a message meant for the model, not for Anya.
  if (edit.line && !edit.line.text.trim())
    return [{ shot: null, field: 'line.text', message: 'Line is empty' }];

  return lineIssues(edit.line, shot.duration, shot.characters, null);
}
