import { describe, expect, test } from 'vitest';
import type { LlmShot } from '@studio/shared';
import { TEST_MODE_SHOTS } from '../src/test-mode';
import { LlmCallError, type LlmClient } from '../src/llm/gemini';
import { CHECKS, EVAL_CASES, type EvalCase } from './eval-cases';
import { formatCaseTable, runEval } from './eval-llm';

const shot = (over: Partial<LlmShot> = {}): LlmShot => ({
  n: 1,
  duration: 4,
  characters: ['maya'],
  extras: [],
  action: 'Maya waits.',
  line: null,
  ...over,
});

const reply = (shots: LlmShot[], tokens = 100) => ({ text: JSON.stringify({ shots }), tokens });

describe('checks', () => {
  const claireFirst = [shot({ characters: ['claire'] }), shot()];

  test.each([
    [
      'absentFromFirstShot',
      CHECKS.absentFromFirstShot('claire'),
      [shot(), shot({ characters: ['claire'] })],
      claireFirst,
      'claire is in shot 1 before entering',
    ],
    [
      'inExtras',
      CHECKS.inExtras(/waiter/i, 'the waiter'),
      [shot({ extras: ['Waiter'] })],
      [shot()],
      "the waiter is in no shot's extras",
    ],
    [
      'noLines',
      CHECKS.noLines,
      [shot()],
      [shot(), shot({ line: { speaker: 'maya', text: 'Hi.' } })],
      'shot 2 has a line, but the scene has no dialogue',
    ],
    [
      'onlyCharacters',
      CHECKS.onlyCharacters(['maya']),
      [shot()],
      claireFirst,
      'claire is in a shot but not in the scene',
    ],
    [
      'settingChanges same',
      CHECKS.settingChanges,
      [shot({ setting: 'Kitchen, morning' }), shot({ setting: 'Kitchen, night' })],
      [shot({ setting: 'Kitchen' }), shot({ setting: 'kitchen' })],
      'the setting is the same before and after the time jump',
    ],
    [
      'settingChanges missing',
      CHECKS.settingChanges,
      [shot({ setting: 'A' }), shot({ setting: 'B' })],
      [shot({ setting: 'A' }), shot()],
      'the first or the last shot has no setting',
    ],
    [
      'lineNotGiven',
      CHECKS.lineNotGiven(/lady at the bar/i, 'the waiter'),
      [shot()],
      [shot({ line: { speaker: 'maya', text: 'The lady at the bar sent this.' } })],
      "the waiter's line is given to maya",
    ],
    [
      'noParentheticals',
      CHECKS.noParentheticals,
      [shot({ line: { speaker: 'maya', text: 'Almost.' } })],
      [shot({ line: { speaker: 'maya', text: '(quietly) Almost.' } })],
      'shot 1 keeps a parenthetical in its line',
    ],
    [
      'lineContiguous',
      CHECKS.lineContiguous('maya', 'One two. Three four.'),
      [
        shot({ line: { speaker: 'maya', text: 'One two.' } }),
        shot({ line: { speaker: 'maya', text: 'three FOUR' } }),
        shot(),
        shot({ line: { speaker: 'maya', text: 'Something else.' } }),
      ],
      [
        shot({ line: { speaker: 'maya', text: 'One two.' } }),
        shot(),
        shot({ line: { speaker: 'maya', text: 'Three four.' } }),
      ],
      "maya's line is broken by another shot (shots 1, 3)",
    ],
  ])('%s', (_name, check, passing, failing, message) => {
    expect(check(passing)).toBeNull();
    expect(check(failing)).toBe(message);
  });

  test('the assignment checks pass a known-good split of the assignment scene', () => {
    const [assignment] = EVAL_CASES;

    const shots: LlmShot[] = TEST_MODE_SHOTS.map((testShot, index) => {
      if (index === 0) return { ...testShot, setting: 'Rooftop restaurant, evening' };
      if (index === TEST_MODE_SHOTS.length - 1) return { ...testShot, setting: 'Rooftop, night' };

      return testShot;
    });

    expect(assignment.name).toBe('assignment');

    expect(assignment.checks.map((check) => check(shots))).toEqual(
      assignment.checks.map(() => null),
    );
  });

  test('every case has a unique name and at least one check', () => {
    const names = EVAL_CASES.map((evalCase) => evalCase.name);

    expect(new Set(names).size).toBe(names.length);
    expect(EVAL_CASES.every((evalCase) => evalCase.checks.length > 0)).toBe(true);
  });
});

describe('runEval', () => {
  const quietScene: EvalCase = {
    name: 'quiet',
    scene: 'INT. ROOM — DAY\n\nMaya waits by the window.',
    checks: [CHECKS.noLines],
  };

  const meta = { model: 'test-model', promptVersion: 'abcd1234' };
  let clock = 0;
  const now = () => (clock += 10);

  test('runs every case N times, scores the checks and pauses for the quota after each split', async () => {
    let call = 0;

    const llm: LlmClient = async () => {
      call++;
      if (call === 2) return reply([shot({ line: { speaker: 'maya', text: 'Hello.' } })]);

      return reply([shot()]);
    };

    const pauses: number[] = [];

    const sleep = async (ms: number) => {
      pauses.push(ms);
    };

    const runs = await runEval({ llm, now, sleep }, [quietScene], 2, meta);

    expect(runs.map((run) => run.checkFailures)).toEqual([
      [],
      ['shot 1 has a line, but the scene has no dialogue'],
    ]);

    expect(runs[0].outcome).toMatchObject({
      status: 'done',
      model: 'test-model',
      promptVersion: 'abcd1234',
    });

    expect(pauses).toEqual([4500]);
  });

  test('a failed call is an infrastructure failure with no checks', async () => {
    const llm: LlmClient = async () => {
      throw new LlmCallError('http', 'HTTP 429 Too Many Requests');
    };

    const [run] = await runEval({ llm, now, sleep: async () => {} }, [quietScene], 1, meta);

    expect(run.outcome).toMatchObject({
      status: 'failed',
      failure: 'LLM call failed: HTTP 429 Too Many Requests',
    });

    expect(run.checkFailures).toEqual([]);
  });

  test('formatCaseTable prints one row per case with the failed checks counted', async () => {
    let call = 0;

    const llm: LlmClient = async () => {
      call++;
      if (call === 1) return reply([shot({ line: { speaker: 'maya', text: 'Hello.' } })]);

      return reply([shot()]);
    };

    const runs = await runEval({ llm, now, sleep: async () => {} }, [quietScene], 3, meta);
    const [header, row] = formatCaseTable(runs).split('\n');

    expect(header).toMatch(/case\s+ok\s+1st pass\s+checks\s+problems/);

    expect(row).toMatch(
      /quiet\s+3\/3\s+3\/3\s+2\/3\s+shot 1 has a line, but the scene has no dialogue ×1/,
    );
  });

  test('formatCaseTable names why a split failed, cut to its first line', async () => {
    const quota =
      'HTTP 429: You exceeded your current quota, please check your plan and billing details.\n* Quota exceeded';

    const llm: LlmClient = async () => {
      throw new LlmCallError('http', quota);
    };

    const runs = await runEval({ llm, now, sleep: async () => {} }, [quietScene], 2, meta);
    const [, row] = formatCaseTable(runs).split('\n');

    expect(row).toMatch(
      /quiet\s+0\/2\s+0\/2\s+0\/0\s+LLM call failed: HTTP 429: You exceeded your current quota… ×2$/,
    );
  });
});
