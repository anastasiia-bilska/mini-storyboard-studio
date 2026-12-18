import { describe, expect, test } from 'vitest';
import { countWords, issueRule, maxWords, validateShotEdit, validateShots } from './rules';
import type { LlmShot } from './schema';

const IDS = ['maya', 'claire'];
const words = (count: number) => Array.from({ length: count }, () => 'word').join(' ');

const shot = (over: Partial<LlmShot> = {}): LlmShot => ({
  n: 1,
  duration: 4,
  characters: ['claire'],
  extras: [],
  action: 'Claire sits down, out of breath',
  line: { speaker: 'claire', text: "You weren't supposed to find out like this." },
  ...over,
});

describe('countWords / maxWords', () => {
  test("counts whitespace-separated words; weren't is one word", () => {
    expect(countWords("You weren't supposed")).toBe(3);
  });

  test('a dash or other punctuation standing alone is not a word; a hyphenated word is one', () => {
    expect(countWords('Wait — what — no — stop')).toBe(4);
    expect(countWords('Wait - what ... no!')).toBe(3);
    expect(countWords('A well-known place')).toBe(3);
  });

  test('word budget is floor(duration × 2.5)', () => {
    expect(maxWords(6)).toBe(15);
    expect(maxWords(2)).toBe(5);
  });
});

describe('validateShots', () => {
  test.each([1, 7])('duration %i s is rejected', (duration) => {
    const issues = validateShots([shot({ duration, line: null })], IDS);

    expect(issues).toEqual([
      { shot: 1, field: 'duration', message: `Duration ${duration} s; allowed 2–6` },
    ]);
  });

  test.each([2, 6])('duration %i s is accepted', (duration) => {
    expect(validateShots([shot({ duration, line: null })], IDS)).toEqual([]);
  });

  test('line fits the word budget: 15 words in 6 s is ok, 16 is not', () => {
    const line = (wordCount: number) => ({ speaker: 'claire', text: words(wordCount) });

    expect(validateShots([shot({ duration: 6, line: line(15) })], IDS)).toEqual([]);

    expect(validateShots([shot({ duration: 6, line: line(16) })], IDS)).toEqual([
      { shot: 1, field: 'line.text', message: '16 words; maximum 15' },
    ]);
  });

  test('characters must exist; extras are free', () => {
    expect(validateShots([shot({ characters: ['waiter'], line: null })], IDS)).toEqual([
      { shot: 1, field: 'characters', message: 'Unknown character "waiter"' },
    ]);

    expect(validateShots([shot({ extras: ['waiter'] })], IDS)).toEqual([]);
  });

  test("speaker must be one of the shot's characters", () => {
    const issues = validateShots([shot({ line: { speaker: 'maya', text: 'Then tell me.' } })], IDS);

    expect(issues).toEqual([
      {
        shot: 1,
        field: 'line.speaker',
        message: `Speaker "maya" is not in this shot's characters`,
      },
    ]);
  });

  test('a shot without a line is ok', () => {
    expect(validateShots([shot({ line: null })], IDS)).toEqual([]);
  });

  test("issues name the shot by its position, not by the model's n", () => {
    const issues = validateShots([shot({ n: 1 }), shot({ n: 1, duration: 9, line: null })], IDS);

    expect(issues).toEqual([{ shot: 2, field: 'duration', message: 'Duration 9 s; allowed 2–6' }]);
  });
});

describe('validateShotEdit', () => {
  const target = { duration: 6, characters: ['claire'] };

  test('applies the word budget of the shot', () => {
    const edit = { action: 'Claire waits', line: { speaker: 'claire', text: words(18) } };

    expect(validateShotEdit(edit, target)).toEqual([
      { shot: null, field: 'line.text', message: '18 words; maximum 15' },
    ]);
  });

  test('an empty or blank line is explained, not left to the schema', () => {
    const edit = { action: 'Claire waits', line: { speaker: 'claire', text: '   ' } };

    expect(validateShotEdit(edit, target)).toEqual([
      { shot: null, field: 'line.text', message: 'Line is empty' },
    ]);
  });

  test("applies the speaker rule against the shot's characters", () => {
    const edit = { action: 'Claire waits', line: { speaker: 'maya', text: 'Now.' } };

    expect(validateShotEdit(edit, target)).toEqual([
      {
        shot: null,
        field: 'line.speaker',
        message: `Speaker "maya" is not in this shot's characters`,
      },
    ]);
  });
});

describe('issueRule', () => {
  test.each([
    ['Response is not valid JSON', 'json'],
    ['Shot 1: action: Too small', 'schema'],
    ['response: Invalid input', 'schema'],
    ['Shot 3: Duration 8 s; allowed 2–6', 'duration'],
    ['Shot 4: Unknown character "bob"', 'characters'],
    ['Shot 6: 18 words; maximum 15', 'words'],
    ['Shot 2: Speaker "maya" is not in this shot\'s characters', 'speaker'],
    [
      'Dialogue differs from the scene starting at word 3 (maya): expected "a", got "b"',
      'dialogue',
    ],
  ])('%s → %s', (error, rule) => expect(issueRule(error)).toBe(rule));
});
