import type { Take } from '@studio/shared';
import type { Db } from '../db';
import { createPool } from './pool';

export type Decide = (take: Take) => { ms: number; fail: boolean };
export type Sleep = (ms: number) => Promise<void>;

/** 5–20 s, about one failure in five (the assignment's simulator). */
export const SIMULATED_FAILURE =
  'The image generator returned an error (simulated: about 1 take in 5 fails)';

export const defaultDecide =
  (random: () => number): Decide =>
  () => ({ ms: 5000 + random() * 15000, fail: random() < 0.2 });

export async function simulateTake(
  take: Take,
  deps: { decide: Decide; sleep: Sleep },
): Promise<string> {
  const { ms, fail } = deps.decide(take);

  await deps.sleep(ms);
  if (fail) throw new Error(SIMULATED_FAILURE);

  return `https://picsum.photos/seed/${take.id}/360/640`;
}

/** Wires the pool to SQLite: SQLite is the source of truth, the pool only executes. */
export function startGeneration(
  db: Db,
  deps: { decide: Decide; sleep: Sleep; now?: () => number },
) {
  const now = deps.now ?? Date.now;

  return createPool({
    limit: 3,
    run: async (takeId) => {
      const take = db.getTake(takeId);

      if (!take) return;
      db.setTakeStatus(takeId, { status: 'generating', startedAt: now() });

      try {
        const imageUrl = await simulateTake(take, deps);

        db.setTakeStatus(takeId, { status: 'done', imageUrl, finishedAt: now() });
      } catch (err) {
        db.setTakeStatus(takeId, {
          status: 'error',
          error: (err as Error).message,
          finishedAt: now(),
        });
      }
    },
  });
}
