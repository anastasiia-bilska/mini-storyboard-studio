import type { ShotView } from '@studio/shared';

export const isShotActive = (shot: ShotView) =>
  shot.status === 'queued' || shot.status === 'generating';

export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(total / 60)).padStart(2, '0');
  const seconds = String(total % 60).padStart(2, '0');

  return `${minutes}:${seconds}`;
}

export function shotStatusText(shot: ShotView, now: number): string {
  switch (shot.status) {
    case 'not_started':
      return 'Not started';
    case 'queued':
      return 'Queued';

    case 'generating': {
      const startedAt = shot.takes[shot.takes.length - 1]?.startedAt ?? now;

      return `Generating · ${formatElapsed(now - startedAt)}`;
    }

    case 'done':
      return 'Done';
    case 'error':
      return 'Failed';
  }
}
