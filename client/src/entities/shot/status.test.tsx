import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { makeShot, makeTake } from '../../shared/testing';
import { ShotStatusText, formatElapsed, isShotActive, shotStatusText } from './index';

afterEach(() => vi.useRealTimers());

describe('shotStatusText', () => {
  test.each([
    ['not_started', 'Not started'],
    ['queued', 'Queued'],
    ['done', 'Done'],
    ['error', 'Failed'],
  ] as const)('%s reads %s', (status, text) => {
    expect(shotStatusText(makeShot({ status }), 0)).toBe(text);
  });

  test('generating shows seconds since the latest take started', () => {
    const shot = makeShot({
      status: 'generating',
      takes: [makeTake({ status: 'generating', startedAt: 10_000 })],
    });

    expect(shotStatusText(shot, 22_000)).toBe('Generating · 00:12');
  });
});

test('formatElapsed pads minutes and seconds and never goes negative', () => {
  expect(formatElapsed(0)).toBe('00:00');
  expect(formatElapsed(65_000)).toBe('01:05');
  expect(formatElapsed(-500)).toBe('00:00');
});

test('only queued and generating shots count as active', () => {
  expect(isShotActive(makeShot({ status: 'queued' }))).toBe(true);
  expect(isShotActive(makeShot({ status: 'generating' }))).toBe(true);
  expect(isShotActive(makeShot({ status: 'done' }))).toBe(false);
  expect(isShotActive(makeShot({ status: 'error' }))).toBe(false);
});

test('the generating label keeps counting between polls', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(20_000);

  const shot = makeShot({
    status: 'generating',
    takes: [makeTake({ status: 'generating', startedAt: 10_000 })],
  });

  render(<ShotStatusText shot={shot} />);
  expect(screen.getByText('Generating · 00:10')).toBeTruthy();
  await vi.advanceTimersByTimeAsync(2000);
  expect(screen.getByText('Generating · 00:12')).toBeTruthy();
});
