import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { CHARACTERS, validateShots } from '@studio/shared';
import { openDb } from './db';
import { recoverSplits } from './generation/recovery';
import { testModeDecide, TEST_MODE_SHOTS } from './test-mode';

test('the e2e LLM stand-in returns 9 shots that pass the rules', () => {
  expect(TEST_MODE_SHOTS).toHaveLength(9);

  expect(
    validateShots(
      TEST_MODE_SHOTS,
      CHARACTERS.map((character) => character.id),
    ),
  ).toEqual([]);
});

test('e2e mode fails only the first take of shots 2 and 5', () => {
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'studio-')), 'tm.db'));
  const sceneId = db.createScene('scene', 1);

  db.insertShots(sceneId, TEST_MODE_SHOTS);
  const shots = db.listShots(sceneId);
  const decide = testModeDecide(db, () => 0);
  const fails = shots.map((shot) => decide(db.insertTake(shot.id, 1, 1)).fail);

  expect(fails).toEqual([false, true, false, false, true, false, false, false, false]);
  expect(decide(db.insertTake(shots[1].id, 1, 2))).toEqual({ ms: 50, fail: false });
  db.close();
});

test('on startup an unfinished split becomes failed', () => {
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'studio-')), 'tm.db'));
  const sceneId = db.createScene('scene', 1);

  recoverSplits(db);

  expect(db.getScene(sceneId)?.split).toMatchObject({
    status: 'failed',
    failure: 'Interrupted by server restart',
  });

  db.close();
});
