import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { EXAMPLE_SCENE, type BoardSnapshot } from '@studio/shared';
import { buildApp } from './app';
import { openDb, type Db } from './db';
import type { LlmClient } from './llm/gemini';
import { PROMPT_VERSION } from './llm/prompt';
import { TEST_MODE_SHOTS } from './test-mode';

const VALID = { text: JSON.stringify({ shots: TEST_MODE_SHOTS }), tokens: 812 };
const INVALID = { text: 'not json', tokens: 5 };

let path: string;
let db: Db;
let enqueued: string[];
let answers: (typeof VALID | Error)[];
let gate: Promise<void>;

const llm: LlmClient = async () => {
  await gate;
  const next = answers.shift() ?? VALID;

  if (next instanceof Error) throw next;

  return next;
};

const app = (withLlm = true) =>
  buildApp({
    db,
    llm: withLlm ? llm : null,
    model: 'test-model',
    generation: { enqueue: (id) => enqueued.push(id) },
  });

beforeEach(() => {
  path = join(mkdtempSync(join(tmpdir(), 'studio-')), 'app.db');
  db = openDb(path);
  enqueued = [];
  answers = [];
  gate = Promise.resolve();
});

afterEach(() => db.close());

const board = async (server: ReturnType<typeof app>, scene?: string) =>
  (
    await server.inject({ url: `/api/board${scene ? `?scene=${scene}` : ''}` })
  ).json() as BoardSnapshot;

async function settled(server: ReturnType<typeof app>) {
  for (let poll = 0; poll < 50; poll++) {
    const snapshot = await board(server);

    if (snapshot.scene?.split.status !== 'running') return snapshot;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  throw new Error('split never finished');
}

async function splitScene(server: ReturnType<typeof app>) {
  const res = await server.inject({
    method: 'POST',
    url: '/api/scenes',
    payload: { text: 'INT. ROOFTOP' },
  });

  expect(res.statusCode).toBe(202);

  return settled(server);
}

describe('scenes', () => {
  test('a split keeps its model and prompt version; outcomes count shots edited since (ADR-033)', async () => {
    const server = app();
    const [firstShot] = (await splitScene(server)).shots;

    db.updateShot(firstShot.id, { action: 'Edited by Anya', line: null, version: 2 });
    answers.push(INVALID, INVALID, INVALID);
    await splitScene(server);

    const outcomes = db.listSplitOutcomes();

    expect(outcomes).toHaveLength(2);

    expect(outcomes).toContainEqual(
      expect.objectContaining({
        status: 'done',
        model: 'test-model',
        promptVersion: PROMPT_VERSION,
        shots: 9,
        editedShots: 1,
      }),
    );

    expect(outcomes).toContainEqual(
      expect.objectContaining({ status: 'failed', failure: 'Validation failed', shots: 0 }),
    );
  });

  test('a speaker missing from the database does not block the split: the check is skipped with that reason (ADR-028)', async () => {
    const server = app();

    for (const text of ['JOHN: Hello there.', 'LATER THAT NIGHT: the table is empty.']) {
      const res = await server.inject({ method: 'POST', url: '/api/scenes', payload: { text } });

      expect(res.statusCode).toBe(202);

      expect((await settled(server)).scene?.split).toMatchObject({
        status: 'done',
        dialogueCheck: 'unknown_speaker',
      });
    }
  });

  test('captions, headings and transitions with a colon are not unknown speakers', async () => {
    const server = app();

    const res = await server.inject({
      method: 'POST',
      url: '/api/scenes',
      payload: {
        text: 'SUPER: THREE DAYS LATER\n\nINT. ROOFTOP: EVENING\n\nCUT TO:\nINT. KITCHEN',
      },
    });

    expect(res.statusCode).toBe(202);
    await settled(server);
  });

  test('the assignment scene is split with the dialogue check passed', async () => {
    const server = app();

    await server.inject({ method: 'POST', url: '/api/scenes', payload: { text: EXAMPLE_SCENE } });
    const done = await settled(server);

    expect(done.scene?.split).toMatchObject({ status: 'done', dialogueCheck: 'ok' });
  });

  test('title, shot type and setting from the model are stored and shown', async () => {
    answers.push({
      text: JSON.stringify({
        shots: TEST_MODE_SHOTS.map((shot, index) =>
          index === 0
            ? { ...shot, title: 'Maya waits', shot_type: 'wide', setting: 'Rooftop, evening' }
            : shot,
        ),
      }),
      tokens: 1,
    });

    const [first, second] = (await splitScene(app())).shots;

    expect(first).toMatchObject({
      title: 'Maya waits',
      shotType: 'wide',
      setting: 'Rooftop, evening',
    });

    expect(second).toMatchObject({ title: null, shotType: null, setting: null });
  });

  test('GET /api/board?scene= returns only the shots of that scene', async () => {
    const server = app();

    const post = (text: string) =>
      server.inject({ method: 'POST', url: '/api/scenes', payload: { text } });

    const first = (await post('INT. KITCHEN')).json().sceneId as string;

    await settled(server);
    const second = (await post('INT. GARDEN')).json().sceneId as string;

    await settled(server);

    const one = await board(server, first);

    expect(one.scenes).toHaveLength(2);
    expect(one.scene?.id).toBe(first);
    expect(one.shots).toHaveLength(9);
    expect(one.shots.every((shot) => shot.sceneId === first)).toBe(true);
    expect((await board(server)).scene?.id).toBe(second);
  });

  test('a scene without NAME: lines is split with the check skipped', async () => {
    expect((await splitScene(app())).scene?.split).toMatchObject({
      status: 'done',
      dialogueCheck: 'skipped',
    });
  });

  test('POST /api/scenes answers 202 at once and splits in the background', async () => {
    let open!: () => void;

    gate = new Promise((resolve) => (open = resolve));
    const server = app();

    const res = await server.inject({
      method: 'POST',
      url: '/api/scenes',
      payload: { text: 'INT. ROOFTOP' },
    });

    expect(res.statusCode).toBe(202);

    expect((await board(server)).scene?.split).toMatchObject({
      status: 'running',
      currentAttempt: 1,
    });

    open();
    const done = await settled(server);

    expect(done.scene?.split).toMatchObject({ status: 'done', attempts: [{ n: 1, tokens: 812 }] });
    expect(done.shots).toHaveLength(9);
    expect(done.shots.every((shot) => shot.status === 'not_started')).toBe(true);
    expect(res.json()).toEqual({ sceneId: done.scene?.id });
  });

  test('without an LLM key: 503 NO_API_KEY with nothing but the explanation', async () => {
    const res = await app(false).inject({
      method: 'POST',
      url: '/api/scenes',
      payload: { text: 'x' },
    });

    expect(res.statusCode).toBe(503);

    expect(res.json()).toEqual({
      code: 'NO_API_KEY',
      message: 'Add GEMINI_API_KEY to .env and restart the server',
    });

    expect((await board(app(false))).llmConfigured).toBe(false);
  });

  test('empty scene text is a 400', async () => {
    const res = await app().inject({ method: 'POST', url: '/api/scenes', payload: { text: '  ' } });

    expect(res.statusCode).toBe(400);
  });

  test('a second scene while one is still splitting is a 409; nothing is created', async () => {
    let open!: () => void;

    gate = new Promise((resolve) => (open = resolve));
    const server = app();

    const post = () =>
      server.inject({ method: 'POST', url: '/api/scenes', payload: { text: 'INT. ROOFTOP' } });

    expect((await post()).statusCode).toBe(202);
    const second = await post();

    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ message: 'A scene is still being split — wait for it' });
    expect((await board(server)).scenes).toHaveLength(1);
    open();
    await settled(server);
  });

  test('scene text over 20 000 characters is a 400', async () => {
    const text = 'x'.repeat(20_001);
    const res = await app().inject({ method: 'POST', url: '/api/scenes', payload: { text } });

    expect(res.statusCode).toBe(400);
  });

  test('a repeated ?scene= is a 400, not a 500 with SQLite internals', async () => {
    const res = await app().inject({ url: '/api/board?scene=a&scene=b' });

    expect(res.statusCode).toBe(400);
    expect(res.body).not.toMatch(/named parameter|SQLITE/i);
  });

  test('an unexpected route error is a 500 with a generic message; details go to the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const server = app();

      vi.spyOn(db, 'listScenes').mockImplementation(() => {
        throw new Error('SQLITE_CORRUPT: internal detail');
      });

      const res = await server.inject({ url: '/api/board' });

      expect(res.statusCode).toBe(500);
      expect(res.json()).toEqual({ message: 'Something went wrong on the server' });
      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  test('an unexpected error keeps the attempts made, logs, and shows no internals', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});

    answers = [INVALID, new Error('SQLITE_BUSY: database is locked')];

    try {
      const failed = await splitScene(app());

      expect(failed.scene?.split).toMatchObject({
        status: 'failed',
        failure: 'Split failed unexpectedly — try again',
        attempts: [{ n: 1, errors: ['Response is not valid JSON'] }],
      });

      expect(log).toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });

  test('splitting again: an unknown scene is a 404, a scene that did not fail is a 409', async () => {
    const server = app();
    const missing = await server.inject({ method: 'POST', url: '/api/scenes/nope/split' });

    expect(missing.statusCode).toBe(404);

    const { sceneId } = await server
      .inject({ method: 'POST', url: '/api/scenes', payload: { text: EXAMPLE_SCENE } })
      .then((response) => response.json());

    await vi.waitFor(async () => expect((await board(server)).scene?.split.status).toBe('done'));
    const done = await server.inject({ method: 'POST', url: `/api/scenes/${sceneId}/split` });

    expect(done.statusCode).toBe(409);
  });

  test('a failed split can be tried again', async () => {
    answers = [INVALID, INVALID, INVALID];
    const server = app();
    const failed = await splitScene(server);

    expect(failed.scene?.split).toMatchObject({ status: 'failed', failure: 'Validation failed' });
    expect(failed.shots).toHaveLength(0);

    const res = await server.inject({
      method: 'POST',
      url: `/api/scenes/${failed.scene!.id}/split`,
    });

    expect(res.statusCode).toBe(202);
    const done = await settled(server);

    expect(done.scene?.split.status).toBe('done');
    expect(done.shots).toHaveLength(9);
  });
});

describe('generation and edits', () => {
  test('Generate all twice queues each shot once', async () => {
    const server = app();
    const { shots } = await splitScene(server);
    const ids = shots.map((shot) => shot.id);

    const gen = (mode: string) =>
      server.inject({ method: 'POST', url: '/api/generate', payload: { shotIds: ids, mode } });

    expect((await gen('all')).json()).toEqual({ enqueued: 9 });
    expect((await gen('all')).json()).toEqual({ enqueued: 0 });
    expect(enqueued).toHaveLength(9);
    expect((await board(server)).counts.queued).toBe(9);
  });

  test('the same shot twice in one request, or an unknown id, queues one take', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;

    const res = await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id, shot.id, 'nope'], mode: 'one' },
    });

    expect(res.json()).toEqual({ enqueued: 1 });
  });

  test('after an edit, Generate all queues the shot again', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;
    const take = db.insertTake(shot.id, 1, 0);

    db.setTakeStatus(take.id, { status: 'done', imageUrl: 'https://img' });

    await server.inject({
      method: 'PATCH',
      url: `/api/shots/${shot.id}`,
      payload: { baseVersion: 1, action: 'Changed', line: shot.line },
    });

    const res = await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id], mode: 'all' },
    });

    expect(res.json()).toEqual({ enqueued: 1 });
  });

  test('Retry failed queues only shots whose current take failed', async () => {
    const server = app();
    const [failed, done, fresh, edited] = (await splitScene(server)).shots;

    const take = (shotId: string, version: number, status: 'error' | 'done') =>
      db.setTakeStatus(db.insertTake(shotId, version, 0).id, { status, finishedAt: 1 });

    take(failed.id, 1, 'error');
    take(done.id, 1, 'done');
    take(edited.id, 1, 'error');

    await server.inject({
      method: 'PATCH',
      url: `/api/shots/${edited.id}`,
      payload: { baseVersion: 1, action: 'Changed', line: edited.line },
    });

    const res = await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [failed.id, done.id, fresh.id, edited.id], mode: 'retry' },
    });

    expect(res.json()).toEqual({ enqueued: 1 });
    expect(db.getTake(enqueued[0])?.shotId).toBe(failed.id);
  });

  test('editing a shot with a queued take is a 409', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;

    await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id], mode: 'one' },
    });

    const res = await server.inject({
      method: 'PATCH',
      url: `/api/shots/${shot.id}`,
      payload: { baseVersion: 1, action: 'Changed', line: shot.line },
    });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ message: 'Editing is available after generation finishes' });
  });

  test('a line of only spaces is a 400', async () => {
    const server = app();
    const shot = (await splitScene(server)).shots.find((candidate) => candidate.line)!;

    const res = await server.inject({
      method: 'PATCH',
      url: `/api/shots/${shot.id}`,
      payload: { baseVersion: 1, action: shot.action, line: { ...shot.line, text: '   ' } },
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ message: 'Line is empty' });
  });

  test('a take made before the last edit can be approved; Generate all then skips the shot', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;

    await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id], mode: 'one' },
    });

    db.setTakeStatus(enqueued[0], { status: 'done', imageUrl: 'https://img', finishedAt: 1 });

    await server.inject({
      method: 'PATCH',
      url: `/api/shots/${shot.id}`,
      payload: { baseVersion: 1, action: 'Changed', line: shot.line },
    });

    const res = await server.inject({
      method: 'POST',
      url: `/api/shots/${shot.id}/approve`,
      payload: { takeId: enqueued[0] },
    });

    expect(res.statusCode).toBe(200);

    await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id], mode: 'all' },
    });

    expect(enqueued).toHaveLength(1);
  });

  test('absurdly long edits and shot lists are a 400', async () => {
    const server = app();
    const shot = (await splitScene(server)).shots.find((candidate) => candidate.line)!;

    const patch = (payload: object) =>
      server
        .inject({ method: 'PATCH', url: `/api/shots/${shot.id}`, payload })
        .then((response) => response.statusCode);

    expect(await patch({ baseVersion: 1, action: 'x'.repeat(2_001), line: null })).toBe(400);

    expect(
      await patch({
        baseVersion: 1,
        action: 'ok',
        line: { speaker: 'claire', text: 'x'.repeat(501) },
      }),
    ).toBe(400);

    const gen = await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: Array.from({ length: 101 }, (_slot, index) => `s${index}`), mode: 'all' },
    });

    expect(gen.statusCode).toBe(400);
  });

  test('an unknown shot or take is a 404, not a 400', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;

    const call = (method: 'PATCH' | 'POST' | 'DELETE', url: string, payload?: object) =>
      server
        .inject({ method, url, payload })
        .then((response) => [response.statusCode, response.json().message]);

    const edit = { baseVersion: 1, action: 'x', line: null };

    expect(await call('PATCH', '/api/shots/nope', edit)).toEqual([404, 'Shot not found']);

    expect(await call('POST', '/api/shots/nope/approve', { takeId: 't' })).toEqual([
      404,
      'Take not found',
    ]);

    expect(await call('POST', `/api/shots/${shot.id}/approve`, { takeId: 'nope' })).toEqual([
      404,
      'Take not found',
    ]);

    expect(await call('DELETE', '/api/shots/nope/approve')).toEqual([404, 'Shot not found']);
  });

  test('DELETE /api/shots/:id/approve removes the approval', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;

    await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id], mode: 'one' },
    });

    db.setTakeStatus(enqueued[0], { status: 'done', imageUrl: 'https://img', finishedAt: 1 });

    await server.inject({
      method: 'POST',
      url: `/api/shots/${shot.id}/approve`,
      payload: { takeId: enqueued[0] },
    });

    expect((await board(server)).progress.approved).toBe(1);

    const res = await server.inject({ method: 'DELETE', url: `/api/shots/${shot.id}/approve` });

    expect(res.statusCode).toBe(200);
    const after = await board(server);

    expect(after.progress.approved).toBe(0);
    expect(after.shots[0].approvedTakeId).toBeNull();
  });

  test('a restart on the same file serves the same shots, takes and approvals', async () => {
    const server = app();
    const [shot] = (await splitScene(server)).shots;

    await server.inject({
      method: 'POST',
      url: '/api/generate',
      payload: { shotIds: [shot.id], mode: 'one' },
    });

    db.setTakeStatus(enqueued[0], { status: 'done', imageUrl: 'https://img', finishedAt: 1 });

    await server.inject({
      method: 'POST',
      url: `/api/shots/${shot.id}/approve`,
      payload: { takeId: enqueued[0] },
    });

    const before = await board(server);

    await server.close();
    db.close();
    db = openDb(path);
    expect(await board(app())).toEqual(before);
  });
});

describe('shot order', () => {
  test('PUT /api/scenes/:id/order renumbers shots and keeps their ids', async () => {
    const server = app();
    const before = await splitScene(server);
    const ids = before.shots.map((shot) => shot.id);
    const reversed = [...ids].reverse();

    const res = await server.inject({
      method: 'PUT',
      url: `/api/scenes/${before.scene!.id}/order`,
      payload: { shotIds: reversed },
    });

    expect(res.statusCode).toBe(200);
    const after = await board(server);

    expect(after.shots.map((shot) => shot.id)).toEqual(reversed);
    expect(after.shots.map((shot) => shot.n)).toEqual(ids.map((_id, index) => index + 1));
  });

  test('an order that drops or repeats a shot is a 400; an unknown scene is a 404', async () => {
    const server = app();
    const snapshot = await splitScene(server);
    const ids = snapshot.shots.map((shot) => shot.id);

    const put = (scene: string, shotIds: string[]) =>
      server.inject({ method: 'PUT', url: `/api/scenes/${scene}/order`, payload: { shotIds } });

    expect((await put(snapshot.scene!.id, ids.slice(1))).statusCode).toBe(400);
    expect((await put(snapshot.scene!.id, [ids[0], ...ids.slice(0, -1)])).statusCode).toBe(400);
    expect((await put('nope', ids)).statusCode).toBe(404);
  });
});

describe('scene name', () => {
  test('PATCH /api/scenes/:id renames the scene; an empty name brings back the derived one', async () => {
    const server = app();
    const snapshot = await splitScene(server);
    const id = snapshot.scene!.id;
    const derived = snapshot.scenes[0].title;

    const rename = (title: string) =>
      server.inject({ method: 'PATCH', url: `/api/scenes/${id}`, payload: { title } });

    expect((await rename('  Rooftop dinner ')).statusCode).toBe(200);
    expect((await board(server)).scenes[0].title).toBe('Rooftop dinner');
    expect((await rename('')).statusCode).toBe(200);
    expect((await board(server)).scenes[0].title).toBe(derived);
    expect((await rename('x'.repeat(81))).statusCode).toBe(400);

    expect(
      (await server.inject({ method: 'PATCH', url: '/api/scenes/nope', payload: { title: 'A' } }))
        .statusCode,
    ).toBe(404);
  });
});
