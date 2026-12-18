import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test, vi } from 'vitest';
import type { Take } from '@studio/shared';
import { openDb } from '../db';
import { createPool } from './pool';
import { SIMULATED_FAILURE, defaultDecide, simulateTake, startGeneration } from './simulator';

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((res, rej) => ((resolve = res), (reject = rej)));

  return { promise, resolve, reject };
}

describe('createPool', () => {
  test('runs at most 3 at once, in enqueue order, and starts the next as soon as one ends', async () => {
    const jobs = new Map<string, ReturnType<typeof deferred>>();
    const started: string[] = [];
    let maxActive = 0;

    const pool = createPool({
      limit: 3,
      run: async (id) => {
        started.push(id);
        maxActive = Math.max(maxActive, pool.active());
        const job = deferred();

        jobs.set(id, job);
        await job.promise;
      },
    });

    const ids = Array.from({ length: 9 }, (_slot, index) => `t${index + 1}`);

    ids.forEach((id) => pool.enqueue(id));
    await flush();
    expect(started).toEqual(['t1', 't2', 't3']);

    jobs.get('t2')!.resolve();
    await flush();
    expect(started).toEqual(['t1', 't2', 't3', 't4']);

    for (const id of ids) {
      jobs.get(id)?.resolve();
      await flush();
    }

    for (const id of ids) {
      jobs.get(id)!.resolve();
      await flush();
    }

    expect(started).toEqual(ids);
    expect(maxActive).toBe(3);
    expect(pool.active()).toBe(0);
  });

  test('one failing job does not stop the others', async () => {
    const done: string[] = [];

    vi.spyOn(console, 'error').mockImplementation(() => {});

    const pool = createPool({
      limit: 3,
      run: async (id) => {
        if (id === 't1') throw new Error('boom');
        done.push(id);
      },
    });

    Array.from({ length: 9 }, (_slot, index) => `t${index + 1}`).forEach((id) => pool.enqueue(id));
    await flush();
    expect(done).toHaveLength(8);
    expect(pool.active()).toBe(0);
  });
});

describe('simulator', () => {
  const take = { id: 'abc-123' } as Take;

  test('defaultDecide: 5–20 s and about one failure in five', () => {
    expect(defaultDecide(() => 0)(take)).toEqual({ ms: 5000, fail: true });
    expect(defaultDecide(() => 0.5)(take)).toEqual({ ms: 12500, fail: false });
  });

  test('a successful take sleeps for its time and returns a 360×640 placeholder', async () => {
    const sleep = vi.fn(async () => {});
    const url = await simulateTake(take, { decide: () => ({ ms: 7000, fail: false }), sleep });

    expect(sleep).toHaveBeenCalledWith(7000);
    expect(url).toMatch(/^https:\/\/picsum\.photos\/seed\/[\w-]+\/360\/640$/);
  });

  test('a failing take throws the simulated failure', async () => {
    const run = simulateTake(take, {
      decide: () => ({ ms: 1, fail: true }),
      sleep: async () => {},
    });

    await expect(run).rejects.toThrow(SIMULATED_FAILURE);
  });
});

describe('startGeneration', () => {
  test('writes generating, then done with the url or error with the message', async () => {
    const db = openDb(join(mkdtempSync(join(tmpdir(), 'studio-')), 'gen.db'));
    const sceneId = db.createScene('scene', 1);

    db.insertShots(sceneId, [
      { n: 1, duration: 3, characters: [], extras: [], action: 'a', line: null },
      { n: 2, duration: 3, characters: [], extras: [], action: 'b', line: null },
    ]);

    const [firstShot, secondShot] = db.listShots(sceneId);
    const ok = db.insertTake(firstShot.id, 1, 1);
    const bad = db.insertTake(secondShot.id, 1, 1);
    const gate = deferred();

    const generation = startGeneration(db, {
      decide: (take) => ({ ms: 1, fail: take.id === bad.id }),
      sleep: () => gate.promise,
      now: () => 42,
    });

    generation.enqueue(ok.id);
    generation.enqueue(bad.id);
    await flush();
    expect(db.getTake(ok.id)).toMatchObject({ status: 'generating', startedAt: 42 });

    gate.resolve();
    await flush();
    expect(db.getTake(ok.id)).toMatchObject({ status: 'done', finishedAt: 42 });
    expect(db.getTake(ok.id)!.imageUrl).toContain('picsum.photos');

    expect(db.getTake(bad.id)).toMatchObject({
      status: 'error',
      error: SIMULATED_FAILURE,
      imageUrl: null,
    });

    db.close();
  });
});
