import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import type { LlmShot } from '@studio/shared';
import { approve, editShot, getSnapshot, removeApproval } from './board';
import { openDb, type Db } from './db';

const SHOT: LlmShot = {
  n: 1,
  duration: 4,
  characters: ['claire'],
  extras: [],
  action: 'Claire sits down, out of breath',
  line: { speaker: 'claire', text: "You weren't supposed to find out like this." },
};

let path: string;
let db: Db;
let sceneId: string;
let shotId: string;

beforeEach(() => {
  path = join(mkdtempSync(join(tmpdir(), 'studio-')), 'test.db');
  db = openDb(path);
  sceneId = db.createScene('scene text', 1000);
  db.insertShots(sceneId, [SHOT, { ...SHOT, n: 2 }]);
  shotId = db.listShots(sceneId)[0].id;
});

afterEach(() => db.close());

const doneTake = (version = 1) => {
  const take = db.insertTake(shotId, version, 2000);

  db.setTakeStatus(take.id, { status: 'done', imageUrl: 'https://img', finishedAt: 3000 });

  return take;
};

const edit = (over = {}) => ({ baseVersion: 1, action: SHOT.action, line: SHOT.line, ...over });
const view = () => getSnapshot(db, sceneId, true).shots[0];

describe('database', () => {
  test('a shot of an unknown scene is refused (foreign keys are enforced)', () => {
    expect(() =>
      db.insertShots('no-such-scene', [
        { n: 1, duration: 3, characters: [], extras: [], action: 'a', line: null },
      ]),
    ).toThrow();
  });
});

describe('editShot', () => {
  test('is refused while the shot has a queued take; shot unchanged', () => {
    db.insertTake(shotId, 1, 2000);

    expect(editShot(db, shotId, edit({ action: 'Claire stands' }))).toEqual({
      ok: false,
      code: 409,
      message: 'Editing is available after generation finishes',
    });

    expect(view().action).toBe(SHOT.action);
  });

  test('is refused when the draft was based on an older version', () => {
    expect(editShot(db, shotId, edit({ baseVersion: 0, action: 'Claire stands' }))).toEqual({
      ok: false,
      code: 409,
      message: 'Shot changed since this draft',
    });
  });

  test('a real change bumps the version, drops approval, marks old takes before edit', () => {
    const take = doneTake();

    expect(approve(db, shotId, take.id)).toEqual({ ok: true });

    expect(editShot(db, shotId, edit({ action: 'Claire stands' }))).toEqual({ ok: true });
    const shot = view();

    expect(shot.action).toBe('Claire stands');
    expect(shot.version).toBe(2);
    expect(shot.approvedTakeId).toBeNull();
    expect(shot.takes[0].beforeEdit).toBe(true);
  });

  test('saving the same values keeps the version', () => {
    expect(editShot(db, shotId, edit())).toEqual({ ok: true });
    expect(view().version).toBe(1);
  });

  test('rejects a line over the word budget', () => {
    const line = { speaker: 'claire', text: Array(11).fill('word').join(' ') };

    expect(editShot(db, shotId, edit({ line }))).toEqual({
      ok: false,
      code: 400,
      message: '11 words; maximum 10',
    });
  });

  test('spaces around the text are trimmed and are not a change', () => {
    const line = { speaker: 'claire', text: ` ${SHOT.line!.text} ` };

    expect(editShot(db, shotId, edit({ action: `${SHOT.action}  `, line }))).toEqual({ ok: true });
    expect(view()).toMatchObject({ version: 1, action: SHOT.action, line: SHOT.line });
  });

  test('rejects an empty action', () => {
    expect(editShot(db, shotId, edit({ action: '  ' }))).toMatchObject({ ok: false, code: 400 });
  });
});

describe('not found', () => {
  test('editing or approving an unknown shot or take is a 404', () => {
    expect(editShot(db, 'nope', edit())).toMatchObject({ ok: false, code: 404 });
    expect(approve(db, 'nope', 'nope')).toMatchObject({ ok: false, code: 404 });
    expect(approve(db, shotId, 'nope')).toMatchObject({ ok: false, code: 404 });
  });
});

describe('db.tx', () => {
  test('a nested transaction is refused instead of silently joining the outer one', () => {
    expect(() => db.tx(() => db.tx(() => 1))).toThrow('Nested transaction');
  });

  test('a failed transaction leaves nothing behind', () => {
    const other = db.createScene('other', 1000);

    expect(() =>
      db.tx(() => {
        db.insertShots(other, [SHOT]);
        throw new Error('boom');
      }),
    ).toThrow('boom');

    expect(db.listShots(other)).toEqual([]);
  });
});

describe('approve', () => {
  test('approves a take made before the last edit; the take keeps its own text', () => {
    const old = doneTake();
    const before = db.getShot(shotId)!.action;

    editShot(db, shotId, edit({ action: 'Claire stands' }));
    expect(approve(db, shotId, old.id)).toEqual({ ok: true });
    const kept = db.listTakes(shotId).find((take) => take.id === old.id)!;

    expect(kept.shotText?.action).toBe(before);
    expect(db.getShot(shotId)!.approvedTakeId).toBe(old.id);
  });

  test('rejects a failed take', () => {
    const take = db.insertTake(shotId, 1, 2000);

    db.setTakeStatus(take.id, { status: 'error', error: 'Generation failed', finishedAt: 3000 });
    expect(approve(db, shotId, take.id)).toMatchObject({ ok: false, code: 400 });
  });

  test('approves a finished take of the current version and counts progress', () => {
    const take = doneTake();

    expect(approve(db, shotId, take.id)).toEqual({ ok: true });
    expect(getSnapshot(db, sceneId, true).progress).toEqual({ approved: 1, total: 2 });
  });

  test('removing the approval frees the shot and takes one off the progress', () => {
    approve(db, shotId, doneTake().id);
    expect(removeApproval(db, shotId)).toEqual({ ok: true });
    expect(view().approvedTakeId).toBeNull();
    expect(getSnapshot(db, sceneId, true).progress).toEqual({ approved: 0, total: 2 });
  });

  test('removing an approval that is not there is fine; an unknown shot is a 404', () => {
    expect(removeApproval(db, shotId)).toEqual({ ok: true });
    expect(removeApproval(db, 'nope')).toMatchObject({ ok: false, code: 404 });
  });

  test('approving another take replaces the previous one', () => {
    const first = doneTake();
    const second = doneTake();

    approve(db, shotId, first.id);
    approve(db, shotId, second.id);
    expect(view().approvedTakeId).toBe(second.id);
  });
});

describe('getSnapshot', () => {
  test('shot status is the latest take status, or not_started', () => {
    expect(view().status).toBe('not_started');
    doneTake();
    db.insertTake(shotId, 1, 4000);
    expect(view().status).toBe('queued');
  });

  test('shots are numbered by position, whatever n the model sent', () => {
    const other = db.createScene('other', 1000);

    db.insertShots(other, [
      { ...SHOT, n: 3 },
      { ...SHOT, n: 3 },
      { ...SHOT, n: 7 },
    ]);

    expect(db.listShots(other).map((shot) => shot.n)).toEqual([1, 2, 3]);
  });

  test('after an edit the status counts only takes of the current version', () => {
    doneTake();
    editShot(db, shotId, edit({ action: 'Claire stands' }));
    expect(view().status).toBe('not_started');
    doneTake(2);
    expect(view().status).toBe('done');
  });

  test('survives closing and reopening the same file', () => {
    approve(db, shotId, doneTake().id);
    const before = getSnapshot(db, sceneId, true);

    db.close();
    db = openDb(path);
    expect(getSnapshot(db, sceneId, true)).toEqual(before);
  });
});

describe('scene list (ADR-010)', () => {
  const titles = (database: Db) =>
    getSnapshot(database, null, true).scenes.map((scene) => scene.title);

  const DAY = Date.UTC(2026, 11, 18);

  test('a scene heading becomes a short title; the time of day is dropped', () => {
    db.createScene('INT. ROOFTOP RESTAURANT — EVENING\n\nMAYA waits.', 2000);
    db.createScene('EXT. HARBOUR - DAWN', 3000);
    expect(titles(db)).toEqual(['Harbour', 'Rooftop restaurant', 'Scene text']);
  });

  test('a leading transition such as FADE IN: is not the title', () => {
    db.createScene('FADE IN:\n\nINT. ROOFTOP RESTAURANT — EVENING\n\nMAYA waits.', 2000);
    expect(titles(db)).toEqual(['Rooftop restaurant', 'Scene text']);
  });

  test('a scene without a usable first line is Untitled with its date', () => {
    db.createScene('INT. \n\nCLAIRE: Hi.', DAY);
    expect(titles(db)[0]).toBe('Untitled scene · 2026-12-18');
  });

  test('an unknown scene id falls back to the latest scene', () => {
    const latest = db.createScene('INT. KITCHEN', 5000);

    expect(getSnapshot(db, 'gone', true).scene?.id).toBe(latest);
  });
});
