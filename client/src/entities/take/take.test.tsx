import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { makeShot, makeTake } from '../../shared/testing';
import { TakeStrip, pickViewingTake } from './index';

describe('pickViewingTake', () => {
  test('prefers the approved take', () => {
    const shot = makeShot({
      approvedTakeId: 'a',
      takes: [makeTake({ id: 'a' }), makeTake({ id: 'b' })],
    });
    expect(pickViewingTake(shot)?.id).toBe('a');
  });

  test('otherwise the latest finished take, even when a newer one failed', () => {
    const shot = makeShot({
      takes: [makeTake({ id: 'a' }), makeTake({ id: 'b' }), makeTake({ id: 'c', status: 'error' })],
    });
    expect(pickViewingTake(shot)?.id).toBe('b');
  });

  test('otherwise the latest take; none for a shot without takes', () => {
    const shot = makeShot({
      takes: [makeTake({ id: 'a', status: 'error' }), makeTake({ id: 'b', status: 'queued' })],
    });
    expect(pickViewingTake(shot)?.id).toBe('b');
    expect(pickViewingTake(makeShot())).toBeNull();
  });
});

describe('TakeStrip', () => {
  const takes = [makeTake({ id: 'a', beforeEdit: true }), makeTake({ id: 'b', status: 'error' })];

  test('numbers the takes, marks old versions and reports the clicked take', () => {
    const onSelect = vi.fn();
    render(<TakeStrip takes={takes} selectedId="b" onSelect={onSelect} />);
    expect(screen.getByText('Before edit')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Take 1/ }));
    expect(onSelect).toHaveBeenCalledWith('a');
    expect(screen.getByRole('button', { name: /Take 2/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});
