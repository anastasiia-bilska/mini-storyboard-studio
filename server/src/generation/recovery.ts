import type { Db } from '../db';

/** After a restart: interrupted takes fail, queued ones resume in queue order (ADR-015). */
export function recover(db: Db, pool: { enqueue(takeId: string): void }, now = Date.now) {
  for (const take of db.listTakesByStatus('generating')) {
    db.setTakeStatus(take.id, {
      status: 'error',
      error: 'Interrupted by server restart',
      finishedAt: now(),
    });
  }

  for (const take of db.listTakesByStatus('queued')) pool.enqueue(take.id);
}

/** After a restart: a split that was still running will never finish. */
export const recoverSplits = (db: Db) => db.failRunningSplits('Interrupted by server restart');
