import { describe, expect, test } from 'vitest';
import { compareDialogue, hasUnparsedCues, parseDialogue, unknownSpeaker } from './dialogue';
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

    for (let start = 0; start < words.length; start += 12)
      out.push(shot(speaker, words.slice(start, start + 12).join(' ')));

    return out;
  });

describe('parseDialogue', () => {
  test('the assignment scene has three lines: claire, maya, claire', () => {
    const lines = parseDialogue(EXAMPLE_SCENE);

    expect(lines.map((line) => line.speaker)).toEqual(['claire', 'maya', 'claire']);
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
    const cut = expected.map((line) => ({
      ...line,
      text: line.text.replace('I wanted to tell you myself, ', ''),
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
    const moved = chunked().map((original) =>
      original.line?.speaker === 'maya' ? shot('claire', original.line.text) : original,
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

describe('parseDialogue: formats the review found (C1, I1, I3)', () => {
  test('a speaker line right after another, without a blank line, starts a new line', () => {
    expect(parseDialogue('CLAIRE: Sit.\nMAYA: No.')).toEqual([
      { speaker: 'claire', text: 'Sit.' },
      { speaker: 'maya', text: 'No.' },
    ]);
  });

  test('a parenthetical after the name is not part of the speaker', () => {
    expect(parseDialogue("MAYA (V.O.): I knew it.\n\nCLAIRE (CONT'D): Sit down.")).toEqual([
      { speaker: 'maya', text: 'I knew it.' },
      { speaker: 'claire', text: 'Sit down.' },
    ]);
  });

  test('headings, transitions and captions with a colon are not dialogue', () => {
    const scene = [
      'SUPER: THREE DAYS LATER',
      'LATER: The restaurant is empty.',
      'INT. ROOFTOP: EVENING',
      'CUT TO:\nINT. KITCHEN - NIGHT',
    ].join('\n\n');

    expect(parseDialogue(scene)).toEqual([]);
  });
});

const IDS = ['claire', 'maya'];

describe('unknownSpeaker (ADR-028)', () => {
  test('names the first NAME: speaker who is not a character', () => {
    expect(unknownSpeaker('CLAIRE: Sit.\n\nJOHN: Hi.\n\nWAITER: Wine?', IDS)).toBe('john');
    expect(unknownSpeaker('LATER THAT NIGHT: the table is empty.', IDS)).toBe('later that night');
  });

  test('is null when every speaker is a character, or there is no dialogue', () => {
    expect(unknownSpeaker(EXAMPLE_SCENE, IDS)).toBeNull();
    expect(unknownSpeaker('FADE IN:\nINT. ROOFTOP\n\nCLAIRE: Sit.', IDS)).toBeNull();
    expect(unknownSpeaker('INT. ROOFTOP', IDS)).toBeNull();
  });
});

describe('hasUnparsedCues', () => {
  test('is false for the assignment scene and for plain transitions', () => {
    expect(hasUnparsedCues(EXAMPLE_SCENE, IDS)).toBe(false);
    expect(hasUnparsedCues('CLAIRE: Sit.\n\nCUT TO:\n\nMAYA: No.', IDS)).toBe(false);
  });

  test('is true when a character speaks in a way the parser does not read', () => {
    expect(hasUnparsedCues('CLAIRE: Sit.\n\nMaya: Hi.', IDS)).toBe(true);
    expect(hasUnparsedCues('CLAIRE: Sit.\nMaya: Hi.', IDS)).toBe(true);
    expect(hasUnparsedCues('CLAIRE:Sit.', IDS)).toBe(true);
    expect(hasUnparsedCues('Maya (V.O.): Hi.', IDS)).toBe(true);
  });

  test('a label that is not a character (Time: 8pm) is not a speaker line', () => {
    expect(hasUnparsedCues('CLAIRE: Sit.\n\nTime: 8pm. Rain.', IDS)).toBe(false);
    expect(hasUnparsedCues('CLAIRE: Sit.\n\nNote to self: call.', IDS)).toBe(false);
  });
});

describe('parseDialogue: more headings and transitions (review round 4)', () => {
  test.each([
    'FADE IN:',
    'FADE OUT:',
    'FADE TO BLACK:',
    'MOMENTS LATER:',
    'CONTINUOUS:',
    'SMASH CUT:',
    'FLASHBACK:',
    'MONTAGE:',
  ])('%s above the next heading is not a speaker line', (heading) => {
    // Written without a blank line, the heading would otherwise read as a speaker with the next line as text.
    expect(parseDialogue(`${heading}\nINT. KITCHEN - DAY\n\nCLAIRE: Sit.`)).toEqual([
      { speaker: 'claire', text: 'Sit.' },
    ]);
  });

  test('a transition with text on the same line is not a speaker line', () => {
    expect(parseDialogue('FADE OUT: Fin.\n\nCLAIRE: Sit.')).toEqual([
      { speaker: 'claire', text: 'Sit.' },
    ]);
  });
});

describe('parser speed', () => {
  test('a very long run of spaces does not stall it', () => {
    const evil = 'A' + ' '.repeat(20_000) + '(';
    const started = performance.now();

    parseDialogue(evil);
    hasUnparsedCues(evil, IDS);
    expect(performance.now() - started).toBeLessThan(200);
  });
});

describe('compareDialogue: parentheticals (I2)', () => {
  test('stage directions in brackets are not demanded and not penalised', () => {
    const scene = [{ speaker: 'claire', text: '(quietly) Sit down.' }];

    expect(compareDialogue(scene, [shot('claire', 'Sit down.')])).toBeNull();

    expect(
      compareDialogue(
        [{ speaker: 'claire', text: 'Sit down.' }],
        [shot('claire', '(quietly) Sit down.')],
      ),
    ).toBeNull();
  });
});
