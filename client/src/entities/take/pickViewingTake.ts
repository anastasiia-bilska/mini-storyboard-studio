import type { ShotView } from '@studio/shared';

export type TakeView = ShotView['takes'][number];

// The take to show first: approved, else the latest finished one, else the latest.
export function pickViewingTake(shot: ShotView): TakeView | null {
  const { takes } = shot;
  return (
    takes.find((t) => t.id === shot.approvedTakeId) ??
    [...takes].reverse().find((t) => t.status === 'done') ??
    takes[takes.length - 1] ??
    null
  );
}
