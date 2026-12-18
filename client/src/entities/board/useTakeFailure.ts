import { useEffect, useRef, useState } from 'react';
import type { BoardSnapshot } from '@studio/shared';

// sceneId and n are kept from the moment of failure: Activity shows only the open scene's news.
export type TakeFailure = {
  id: string;
  shotId: string;
  sceneId: string;
  n: number;
  at: number;
  text: string;
};

const KEEP = 5;
const HISTORY = 50;

// Takes that failed while Anya was watching (the last few, each one a notification): a take seen queued or generating in the
// previous poll and failed in this one. Takes that had already failed before the page loaded are
// not news, so the first snapshot never raises it.
export function useTakeFailure(board: BoardSnapshot | null) {
  const seen = useRef<Map<string, string> | null>(null);
  const [failures, setFailures] = useState<TakeFailure[]>([]);
  // Everything that failed this session, newest first, for the Activity panel.
  const [history, setHistory] = useState<TakeFailure[]>([]);

  useEffect(() => {
    if (!board) return;
    const before = seen.current;
    const now = new Map<string, string>();
    const fresh: TakeFailure[] = [];

    for (const shot of board.shots) {
      for (const [index, take] of shot.takes.entries()) {
        now.set(take.id, take.status);
        const was = before?.get(take.id);

        if (take.status !== 'error' || (was !== 'queued' && was !== 'generating')) continue;
        const doneIndex = shot.takes.findIndex((candidate) => candidate.status === 'done');

        fresh.push({
          id: take.id,
          shotId: shot.id,
          sceneId: board.scene?.id ?? '',
          n: shot.n,
          at: Date.now(),
          text:
            `Shot ${shot.n} · Take ${index + 1} failed.` +
            (doneIndex >= 0 ? ` Take ${doneIndex + 1} is still available.` : ''),
        });
      }
    }

    seen.current = now;
    if (!fresh.length) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacts to a new poll result
    setFailures((list) => [...list, ...fresh].slice(-KEEP));
    setHistory((list) => [...fresh.reverse(), ...list].slice(0, HISTORY));
  }, [board]);

  return {
    failures,
    history,
    dismiss: (id: string) => setFailures((list) => list.filter((failure) => failure.id !== id)),
  };
}
