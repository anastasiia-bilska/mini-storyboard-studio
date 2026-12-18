import { describe, expect, test } from 'vitest';
import { compareDialogue, parseDialogue } from './dialogue';
import { EXAMPLE_SCENE } from './fixtures';
import { countWords } from './rules';
import type { LlmShot } from './schema';

const shot = (speaker: string, text: string): LlmShot => ({
  n: 1,
  duration: 6,
  characters: [speaker],
  extras: [],
  action: 'Action',
  line: { speaker, text },
});

/** The scene's dialogue cut into shots of at most 12 words, in order. */
const chunked = (lines = parseDialogue(EXAMPLE_SCENE)): LlmShot[] =>
  lines.flatMap(({ speaker, text }) => {
    const words = text.split(/\s+/);
    const out: LlmShot[] = [];
    for (let i = 0; i < words.length; i += 12)
      out.push(shot(speaker, words.slice(i, i + 12).join(' ')));
    return out;
  });

describe('parseDialogue', () => {
  test('the assignment scene has three lines: claire, maya, claire', () => {
    const lines = parseDialogue(EXAMPLE_SCENE);
    expect(lines.map((l) => l.speaker)).toEqual(['claire', 'maya', 'claire']);
    expect(countWords(lines[0].text)).toBe(46);
    expect(lines[0].text.startsWith("You weren't supposed")).toBe(true);
    expect(lines[0].text).not.toContain('\n');
  });

  test('LATER. and A WAITER sets down… are not lines', () => {
    expect(
      parseDialogue('LATER. The restaurant is empty.\n\nA WAITER sets down two glasses.'),
    ).toEqual([]);
  });
});

describe('compareDialogue', () => {
  const expected = parseDialogue(EXAMPLE_SCENE);

  test('the same words cut into several shots match', () => {
    expect(compareDialogue(expected, chunked())).toBeNull();
  });

  test('a shortened line names the word where it starts to differ', () => {
    const cut = expected.map((l) => ({
      ...l,
      text: l.text.replace('I wanted to tell you myself, ', ''),
    }));
    expect(cut[0].text).not.toBe(expected[0].text);
    const issue = compareDialogue(expected, chunked(cut));
    expect(issue?.message).toBe(
      'Dialogue differs from the scene starting at word 9 (claire): expected "i wanted to tell you", got "before the board meeting before"',
    );
  });

  test('swapped lines are a difference', () => {
    const swapped = [
      ...chunked().slice(0, 4),
      shot('claire', "I'm not leaving you alone with this."),
      shot('maya', 'Then tell me. Now.'),
    ];
    expect(compareDialogue(expected, swapped)?.message).toMatch(/starting at word 47 \(maya\)/);
  });

  test('the same words given to another speaker are a difference', () => {
    const moved = chunked().map((s) =>
      s.line?.speaker === 'maya' ? shot('claire', s.line.text) : s,
    );
    expect(compareDialogue(expected, moved)?.message).toMatch(/starting at word 47 \(maya\)/);
  });

  test('missing words at the end are a difference', () => {
    const issue = compareDialogue(expected, chunked().slice(0, -1));
    expect(issue?.message).toContain('got "(nothing)"');
  });

  test('curly and straight apostrophes and quotes are the same', () => {
    const scene = [{ speaker: 'claire', text: 'I’m not “leaving” you.' }];
    expect(compareDialogue(scene, [shot('claire', `I'm not "leaving" you.`)])).toBeNull();
  });
});
