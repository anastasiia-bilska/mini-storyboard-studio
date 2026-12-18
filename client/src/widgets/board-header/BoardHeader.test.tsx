import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import type { BoardSnapshot } from '@studio/shared';
import { writeShotDraft } from '../../shared/lib';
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

test('bulk actions leave out shots with a local draft and say how many', () => {
  writeShotDraft('a', { baseVersion: 1, action: 'Changed', line: null });
  writeShotDraft('c', { baseVersion: 1, action: 'Changed', line: null });

  const board = {
    progress: { approved: 0, total: 4 },
    counts: { queued: 0, generating: 0, failed: 2 },
    shots: [
      makeShot({ id: 'a', status: 'not_started' }),
      makeShot({ id: 'b', status: 'not_started' }),
      makeShot({ id: 'c', status: 'error' }),
      makeShot({ id: 'd', status: 'error' }),
    ],
  } as BoardSnapshot;

  render(<BoardHeader board={board} refresh={vi.fn()} />);
  expect(screen.getByRole('button', { name: 'Generate all (1)' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Retry failed (1)' })).toBeTruthy();
  expect(screen.getByText('2 shots with unsaved changes skipped')).toBeTruthy();
});

test('one skipped shot is singular', () => {
  writeShotDraft('a', { baseVersion: 1, action: 'Changed', line: null });

  const board = {
    progress: { approved: 0, total: 1 },
    counts: { queued: 0, generating: 0, failed: 0 },
    shots: [makeShot({ id: 'a', status: 'not_started' })],
  } as BoardSnapshot;

  render(<BoardHeader board={board} refresh={vi.fn()} />);
  expect(screen.getByText('1 shot with unsaved changes skipped')).toBeTruthy();
});

test('Scene & history shows the scene text and the split attempts', () => {
  const board = {
    progress: { approved: 0, total: 1 },
    counts: { queued: 0, generating: 0, failed: 0 },
    shots: [makeShot()],
    scene: {
      id: 's',
      text: 'MAYA waits.',
      split: {
        status: 'done',
        failure: null,
        currentAttempt: 2,
        attempts: [
          { n: 1, errors: ['Shot 3: duration 8 s, must be 2–6'], tokens: 10, ms: 1 },
          { n: 2, errors: [], tokens: 10, ms: 1 },
        ],
      },
    },
  } as unknown as BoardSnapshot;

  render(<BoardHeader board={board} refresh={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Scene & history' }));
  expect(screen.getByText('MAYA waits.')).toBeTruthy();
  expect(screen.getByText('Shot 3: duration 8 s, must be 2–6')).toBeTruthy();
  expect(screen.getByText('Attempt 2 of 3 · passed')).toBeTruthy();
});
