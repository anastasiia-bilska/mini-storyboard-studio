// The eval set (ADR-033): scenes that each aim at one rule or one weak spot, with checks the
// validator does not make. The validator already guarantees the hard rules (shape, duration,
// characters, words, verbatim dialogue), so a check here looks for what passes it but is wrong.
// Checks are code, not an LLM judge: the same shots always get the same verdict.
import { EXAMPLE_SCENE, sceneDialogue, type LlmShot } from '@studio/shared';

/** null when the shots pass, otherwise what is wrong, in words. */
export type ShotCheck = (shots: LlmShot[]) => string | null;

export type EvalCase = { name: string; scene: string; checks: ShotCheck[] };

const shotNumbers = (indexes: number[]) => indexes.map((index) => index + 1).join(', ');

/** Case and punctuation ignored, as the dialogue check does (ADR-017). */
const normalized = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The scene's first line of this speaker, as the dialogue parser reads it. */
const sceneLine = (scene: string, speaker: string): string => {
  const line = sceneDialogue(scene, ['maya', 'claire']).lines.find(
    (candidate) => candidate.speaker === speaker,
  );

  if (!line) throw new Error(`No line of ${speaker} in the eval scene`);

  return line.text;
};

export const CHECKS = {
  absentFromFirstShot:
    (characterId: string): ShotCheck =>
    (shots) => {
      if (!shots[0]?.characters.includes(characterId)) return null;

      return `${characterId} is in shot 1 before entering`;
    },

  inExtras:
    (pattern: RegExp, who: string): ShotCheck =>
    (shots) => {
      if (shots.some((shot) => shot.extras.some((extra) => pattern.test(extra)))) return null;

      return `${who} is in no shot's extras`;
    },

  noLines: ((shots) => {
    const index = shots.findIndex((shot) => shot.line !== null);

    if (index === -1) return null;

    return `shot ${index + 1} has a line, but the scene has no dialogue`;
  }) as ShotCheck,

  onlyCharacters:
    (characterIds: string[]): ShotCheck =>
    (shots) => {
      const stranger = shots
        .flatMap((shot) => shot.characters)
        .find((id) => !characterIds.includes(id));

      if (!stranger) return null;

      return `${stranger} is in a shot but not in the scene`;
    },

  // A missing setting fails: the case is there to see the setting change (ADR-006 asks for it).
  settingChanges: ((shots) => {
    const first = shots[0]?.setting?.trim().toLowerCase();
    const last = shots.at(-1)?.setting?.trim().toLowerCase();

    if (!first || !last) return 'the first or the last shot has no setting';
    if (first === last) return 'the setting is the same before and after the time jump';

    return null;
  }) as ShotCheck,

  lineNotGiven:
    (pattern: RegExp, who: string): ShotCheck =>
    (shots) => {
      const shot = shots.find((candidate) => candidate.line && pattern.test(candidate.line.text));

      if (!shot?.line) return null;

      return `${who}'s line is given to ${shot.line.speaker}`;
    },

  // The prompt does not ask for this yet ("keep every line word for word"): a first target for the
  // improvement loop, not a model error (ADR-033).
  noParentheticals: ((shots) => {
    const index = shots.findIndex((shot) => shot.line?.text.includes('('));

    if (index === -1) return null;

    return `shot ${index + 1} keeps a parenthetical in its line`;
  }) as ShotCheck,

  /**
   * The pieces of one long line stay in consecutive shots (the prompt asks for it). Only shots of
   * that speaker whose text is part of that line count: the speaker's other lines may be anywhere.
   */
  lineContiguous:
    (speaker: string, sceneLine: string): ShotCheck =>
    (shots) => {
      const wholeLine = normalized(sceneLine);

      const indexes = shots.flatMap((shot, index) => {
        if (shot.line?.speaker !== speaker) return [];

        return wholeLine.includes(normalized(shot.line.text)) ? [index] : [];
      });

      const isContiguous = indexes.every(
        (index, position) => position === 0 || index === indexes[position - 1] + 1,
      );

      if (isContiguous) return null;

      return `${speaker}'s line is broken by another shot (shots ${shotNumbers(indexes)})`;
    },
};

const LONG_MONOLOGUE_SCENE = `INT. OFFICE — NIGHT

MAYA stands at the window. CLAIRE sits at the desk and does not look up.

MAYA: I spent six years building this company with you, and you sold it in one afternoon without a single phone call. Don't tell me it was for the family. Don't tell me it was the board. Look at me and tell me the truth.

Claire closes the laptop.`;

export const EVAL_CASES: EvalCase[] = [
  {
    name: 'assignment',
    scene: EXAMPLE_SCENE,
    checks: [
      CHECKS.absentFromFirstShot('claire'),
      CHECKS.inExtras(/waiter/i, 'the waiter'),
      CHECKS.settingChanges,
      CHECKS.lineContiguous('claire', sceneLine(EXAMPLE_SCENE, 'claire')),
    ],
  },
  {
    name: 'no-dialogue',
    scene: `EXT. CITY PARK — MORNING

MAYA jogs along the lake path, earbuds in. She stops at a bench, out of breath, and checks her watch.

A DOG runs up to her. She kneels and scratches its ears, smiling for the first time today.`,
    checks: [CHECKS.noLines, CHECKS.onlyCharacters(['maya'])],
  },
  {
    name: 'long-monologue',
    scene: LONG_MONOLOGUE_SCENE,
    checks: [
      CHECKS.lineContiguous('maya', sceneLine(LONG_MONOLOGUE_SCENE, 'maya')),
      CHECKS.onlyCharacters(['maya', 'claire']),
    ],
  },
  {
    name: 'unknown-speaker',
    scene: `INT. ROOFTOP RESTAURANT — EVENING

MAYA sits alone at a corner table. A WAITER approaches with a bottle.

WAITER: The lady at the bar sent this for you.

MAYA: Tell her I'm not interested.

She turns back to the city lights.`,
    checks: [
      CHECKS.lineNotGiven(/lady at the bar/i, 'the waiter'),
      CHECKS.inExtras(/waiter/i, 'the waiter'),
      CHECKS.onlyCharacters(['maya']),
    ],
  },
  {
    name: 'time-jump',
    scene: `INT. KITCHEN — MORNING

CLAIRE pours coffee and reads the newspaper at the counter.

LATER. The kitchen is dark, only the fridge light is on. Claire sits at the table with the same cold cup.`,
    checks: [CHECKS.settingChanges, CHECKS.noLines, CHECKS.onlyCharacters(['claire'])],
  },
  {
    name: 'parentheticals',
    scene: `INT. CAR — NIGHT

MAYA drives. CLAIRE sleeps in the passenger seat.

MAYA (V.O.): I should have turned around right then.

CLAIRE: (quietly) Are we there yet?

MAYA: Almost.`,
    checks: [CHECKS.noParentheticals, CHECKS.onlyCharacters(['maya', 'claire'])],
  },
];
