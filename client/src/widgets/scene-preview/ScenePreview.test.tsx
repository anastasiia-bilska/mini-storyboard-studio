import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeShot, makeTake } from '../../shared/testing';
import { ScenePreview } from './index';

const take = (id: string, imageUrl: string) => ({
  ...makeTake({ id, imageUrl }),
  beforeEdit: false,
});
const shots = [
  makeShot({ id: 'a', n: 1, duration: 4, takes: [take('t1', '/a.png')] }),
  makeShot({ id: 'b', n: 2, duration: 3, takes: [] }),
  makeShot({ id: 'c', n: 3, duration: 2, takes: [take('t3', '/c.png')] }),
];
const current = () => screen.getByRole('button', { current: true });
afterEach(() => vi.useRealTimers());

test('plays each shot for its duration; a shot without a frame holds a placeholder', () => {
  vi.useFakeTimers();
  render(<ScenePreview shots={shots} startShotId={null} onOpenShot={vi.fn()} onClose={vi.fn()} />);
  expect(screen.getByText('3 shots · 2 with frames · 9 sec')).toBeTruthy();
  expect(screen.getByAltText('Shot 1 frame').getAttribute('src')).toBe('/a.png');
  act(() => vi.advanceTimersByTime(4200));
  expect(current().textContent).toMatch(/^Shot 2/);
  expect(screen.getByText('Waiting for a ready frame')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Pause preview' }));
  act(() => vi.advanceTimersByTime(5000));
  expect(current().textContent).toMatch(/^Shot 2/);
});

test('Preview from here starts at that shot; the sequence seeks; Open shot hands its id back', () => {
  const onOpenShot = vi.fn();
  render(<ScenePreview shots={shots} startShotId="c" onOpenShot={onOpenShot} onClose={vi.fn()} />);
  expect(current().textContent).toMatch(/^Shot 3/);
  fireEvent.click(screen.getByText('Shot 2', { selector: 'p' }));
  expect(current().textContent).toMatch(/^Shot 2/);
  fireEvent.click(screen.getByRole('button', { name: 'Open shot' }));
  expect(onOpenShot).toHaveBeenCalledWith('b');
});
