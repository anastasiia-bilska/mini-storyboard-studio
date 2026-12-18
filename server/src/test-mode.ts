import type { LlmShot } from '@studio/shared';
import type { Db } from './db';
import type { Decide } from './generation/simulator';
import type { LlmClient } from './llm/gemini';

// STUDIO_TEST_MODE=e2e only: a fixed LLM answer and a fast, deterministic simulator.
const claire = (text: string) => ({ speaker: 'claire', text });

export const TEST_MODE_SHOTS: LlmShot[] = [
  {
    n: 1,
    duration: 4,
    characters: ['maya'],
    extras: [],
    action:
      'Maya waits at a corner table, city lights behind her, and checks her phone. No messages.',
    line: null,
  },
  {
    n: 2,
    duration: 3,
    characters: ['claire', 'maya'],
    extras: [],
    action: 'Claire arrives out of breath and sits down without asking.',
    line: null,
  },
  {
    n: 3,
    duration: 6,
    characters: ['claire', 'maya'],
    extras: [],
    action: 'Claire leans in, speaking fast.',
    line: claire("You weren't supposed to find out like this. I wanted to tell you myself,"),
  },
  {
    n: 4,
    duration: 6,
    characters: ['claire'],
    extras: [],
    action: 'Close on Claire.',
    line: claire('before the board meeting, before anyone from the family could twist it into'),
  },
  {
    n: 5,
    duration: 6,
    characters: ['claire'],
    extras: [],
    action: 'Claire holds back tears.',
    line: claire("something it isn't, because I know how it looks and I know what"),
  },
  {
    n: 6,
    duration: 3,
    characters: ['claire', 'maya'],
    extras: [],
    action: 'Claire looks down.',
    line: claire('you think of me right now.'),
  },
  {
    n: 7,
    duration: 2,
    characters: ['maya'],
    extras: [],
    action: 'Maya holds her gaze.',
    line: { speaker: 'maya', text: 'Then tell me. Now.' },
  },
  {
    n: 8,
    duration: 5,
    characters: ['claire', 'maya'],
    extras: ['waiter'],
    action:
      'A waiter sets down two glasses of wine. Claire slides a folded document across; Maya reads it, her hand shaking.',
    line: null,
  },
  {
    n: 9,
    duration: 4,
    characters: ['claire', 'maya'],
    extras: [],
    action:
      "Later, the restaurant is empty and dark. Maya, in Claire's grey jacket, stands at the railing; Claire joins her and Maya takes her hand.",
    line: claire("I'm not leaving you alone with this."),
  },
];

export const testModeLlm: LlmClient = async () => ({
  text: JSON.stringify({ shots: TEST_MODE_SHOTS }),
  tokens: 0,
});

/** 50–200 ms; the first take of shots 2 and 5 fails, every later take succeeds. */
export const testModeDecide =
  (db: Db, random: () => number): Decide =>
  (take) => {
    const shot = db.getShot(take.shotId);
    const first = db.listTakes(take.shotId)[0]?.id === take.id;

    return { ms: 50 + random() * 150, fail: first && (shot?.n === 2 || shot?.n === 5) };
  };
