import { renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import type { BoardSnapshot } from '@studio/shared';
import { makeShot, makeTake } from '../../shared/testing';
import { useTakeFailure } from './useTakeFailure';

const board = (takes: ReturnType<typeof makeTake>[]) =>
  ({ shots: [makeShot({ id: 's5', n: 5, takes })] }) as unknown as BoardSnapshot;

test('a take that fails while watched raises a notification; one failed before load does not', () => {
  const failed = makeTake({ id: 'b', status: 'error', imageUrl: null });

  const { result, rerender } = renderHook(({ snapshot }) => useTakeFailure(snapshot), {
    initialProps: { snapshot: board([makeTake({ id: 'a' }), failed]) },
  });

  expect(result.current.failures).toEqual([]);

  rerender({
    snapshot: board([makeTake({ id: 'a' }), failed, makeTake({ id: 'c', status: 'generating' })]),
  });

  rerender({
    snapshot: board([
      makeTake({ id: 'a' }),
      failed,
      makeTake({ id: 'c', status: 'error', imageUrl: null }),
    ]),
  });

  expect(result.current.failures).toEqual([
    {
      id: 'c',
      shotId: 's5',
      sceneId: '',
      n: 5,
      at: expect.any(Number),
      text: 'Shot 5 · Take 3 failed. Take 1 is still available.',
    },
  ]);
});
