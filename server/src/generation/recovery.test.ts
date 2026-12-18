import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { openDb } from '../db';
import { recover } from './recovery';

test('restart: generating becomes an error, queued go back to the pool in queue order', () => {
  const db = openDb(join(mkdtempSync(join(tmpdir(), 'studio-')), 'rec.db'));
  const sceneId = db.createScene('scene', 1);

  db.insertShots(sceneId, [
    { n: 1, duration: 3, characters: [], extras: [], action: 'a', line: null },
  ]);

  const [shot] = db.listShots(sceneId);
  // queuedAt runs backwards so ordering by it would give the wrong order; seq is the queue.
  const first = db.insertTake(shot.id, 1, 300);
  const running = db.insertTake(shot.id, 1, 200);
  const second = db.insertTake(shot.id, 1, 100);

  db.setTakeStatus(running.id, { status: 'generating', startedAt: 250 });

  const enqueued: string[] = [];

  recover(db, { enqueue: (id) => enqueued.push(id) }, () => 777);

  expect(db.getTake(running.id)).toMatchObject({
    status: 'error',
    error: 'Interrupted by server restart',
    finishedAt: 777,
  });

  expect(enqueued).toEqual([first.id, second.id]);
  db.close();
});
