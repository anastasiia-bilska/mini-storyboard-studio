import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { makeShot, makeTake } from '../../shared/testing';
import { TakeStrip, TakeThumb, pickViewingTake } from './index';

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
    expect(screen.getByRole('button', { name: /before edit/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Take 1/ }));
    expect(onSelect).toHaveBeenCalledWith('a');

    expect(screen.getByRole('button', { name: /Take 2/ }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });
});

describe('TakeThumb', () => {
  const imageOf = (shot: ReturnType<typeof makeShot>) => {
    const { container } = render(<TakeThumb shot={shot} />);

    return container.querySelector('img')?.getAttribute('src') ?? null;
  };

  test('shows the approved take, even when a newer one has finished', () => {
    const shot = makeShot({
      approvedTakeId: 'a',
      takes: [makeTake({ id: 'a', imageUrl: 'a.png' }), makeTake({ id: 'b', imageUrl: 'b.png' })],
    });

    expect(imageOf(shot)).toBe('a.png');
  });

  test('otherwise the latest finished take', () => {
    const shot = makeShot({
      takes: [makeTake({ id: 'a', imageUrl: 'a.png' }), makeTake({ id: 'b', imageUrl: 'b.png' })],
    });

    expect(imageOf(shot)).toBe('b.png');
  });

  test('without a finished take it is a 9:16 placeholder carrying the shot status', () => {
    const shot = makeShot({
      status: 'error',
      takes: [makeTake({ status: 'error', imageUrl: null })],
    });

    const { container } = render(<TakeThumb shot={shot} />);

    expect(container.querySelector('img')).toBeNull();
    const slot = screen.getByTestId('thumb');

    expect(slot.getAttribute('data-status')).toBe('error');
    expect(slot.textContent).toBe('');
  });
});

test('the approved take carries a check and says so in its name', () => {
  const takes = [makeTake({ id: 'a' }), makeTake({ id: 'b' })].map((take) => ({
    ...take,
    beforeEdit: false,
  }));

  render(<TakeStrip takes={takes} selectedId="b" approvedId="a" onSelect={() => {}} />);
  expect(screen.getByRole('button', { name: 'Take 1 · approved' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Take 2' })).toBeTruthy();
});
