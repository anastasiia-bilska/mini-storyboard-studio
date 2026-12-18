import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { BoardSnapshot } from '@studio/shared';
import { makeShot } from '../../shared/testing';
import { BoardHeader } from './index';

test('shows progress, counters and the number of shots still to generate', () => {
  const board = {
    progress: { approved: 4, total: 9 },
    counts: { queued: 1, generating: 2, failed: 3 },
    shots: [
      makeShot({ status: 'not_started' }),
      makeShot({ id: 'b', status: 'done' }),
      makeShot({ id: 'c', status: 'error' }),
    ],
  } as BoardSnapshot;
  render(<BoardHeader board={board} refresh={vi.fn()} />);
  expect(screen.getByText('4 of 9 shots approved')).toBeTruthy();
  expect(screen.getByText('2 generating · 1 queued · 3 failed')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Generate all (1)' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Retry failed (1)' })).toBeTruthy();
});
