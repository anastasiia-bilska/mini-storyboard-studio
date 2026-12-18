import { useCallback, useEffect, useRef, useState } from 'react';
import type { BoardSnapshot } from '@studio/shared';
import { getBoard } from '../../shared/api';

const POLL_MS = 1500; // ADR-002

export function useBoard(sceneId: string | null) {
  const [board, setBoard] = useState<BoardSnapshot | null>(null);
  const [offline, setOffline] = useState(false);
  const issued = useRef(0);
  const applied = useRef(0);

  const refresh = useCallback(async () => {
    const id = ++issued.current;
    let next: BoardSnapshot;

    try {
      next = await getBoard(sceneId);
    } catch {
      if (id > applied.current) setOffline(true);

      return;
    }

    // Drop answers that arrive after a newer one was already shown.
    if (id < applied.current) return;
    applied.current = id;
    setBoard(next);
    setOffline(false);
  }, [sceneId]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), POLL_MS);

    return () => clearInterval(timer);
  }, [refresh]);

  return { board, offline, refresh };
}
