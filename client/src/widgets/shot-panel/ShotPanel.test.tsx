import { fireEvent, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { makeShot, makeTake } from '../../shared/testing';
import { ShotPanel } from './index';

const panel = (shot = makeShot()) => render(<ShotPanel shot={shot} refresh={vi.fn()} />);
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement;

test('shows the shot header, details and the take being viewed', () => {
  panel(
    makeShot({
      n: 5,
      duration: 3,
      status: 'done',
      setting: 'Rooftop table',
      takes: [makeTake({ imageUrl: 'https://img.test/x.png' })],
    }),
  );

  expect(screen.getByText('Shot 5')).toBeTruthy();
  expect(screen.getByText('3 s')).toBeTruthy();
  expect(screen.getByText('Done')).toBeTruthy();
  expect(screen.getByText('Rooftop table')).toBeTruthy();

  expect(screen.getByRole('img', { name: 'Take 1' }).getAttribute('src')).toBe(
    'https://img.test/x.png',
  );
});

test('a failed take says why it failed, what to do, and keeps Approve off', () => {
  panel(
    makeShot({
      status: 'error',
      takes: [makeTake({ status: 'error', imageUrl: null, error: 'Provider timed out' })],
    }),
  );

  expect(screen.getByText('Take 1 failed: Provider timed out. Generate a new take.')).toBeTruthy();
  expect(button('Approve').disabled).toBe(true);
  expect(button('Generate new take').disabled).toBe(false);
});

test('a take from before an edit is marked, can be approved and shows its own text', () => {
  panel(
    makeShot({
      status: 'not_started',
      version: 2,
      action: 'Claire stands up.',
      takes: [
        makeTake({
          beforeEdit: true,
          shotVersion: 1,
          shotText: { action: 'Claire sits down.', line: null },
        }),
      ],
    }),
  );

  // An edited shot opens on its empty new take, waiting for Generate.
  expect(screen.getByText('Take 2 for v2 is not generated yet. Press Generate.')).toBeTruthy();
  expect(button('Generate')).toBeTruthy();
  expect(screen.getByText('Claire stands up.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Take 1 · before edit' }));
  expect(button('Approve').disabled).toBe(false);
  expect(screen.getByText('Claire sits down.')).toBeTruthy();
  expect(screen.queryByText('Claire stands up.')).toBeNull();
  expect(screen.getByText(/Take 1 was made for v1; this is its text/)).toBeTruthy();
});

test('while generating, editing is locked and a new take cannot be requested', () => {
  panel(
    makeShot({
      status: 'generating',
      takes: [makeTake({ status: 'generating', imageUrl: null, startedAt: Date.now() })],
    }),
  );

  expect(button('Generate new take').disabled).toBe(true);
  expect(button('Edit').disabled).toBe(true);
  expect(screen.getByText(/^Generating the frame · 00:0\d$/)).toBeTruthy();
  expect(screen.getAllByRole('progressbar').length).toBeGreaterThan(0);
});

test('choosing another take in the strip changes the preview', () => {
  panel(
    makeShot({
      status: 'done',
      takes: [
        makeTake({ id: 'a', imageUrl: 'https://img.test/a.png', beforeEdit: true }),
        makeTake({ id: 'b', imageUrl: 'https://img.test/b.png' }),
      ],
    }),
  );

  expect(screen.getByRole('img', { name: 'Take 2' }).getAttribute('src')).toBe(
    'https://img.test/b.png',
  );

  fireEvent.click(screen.getByRole('button', { name: /Take 1/ }));

  expect(screen.getByRole('img', { name: 'Take 1' }).getAttribute('src')).toBe(
    'https://img.test/a.png',
  );
});

test('shows the shot type next to the duration', () => {
  panel(makeShot({ shotType: 'close_up' }));
  expect(screen.getByText('4 s · close up')).toBeTruthy();
});

test('a collapsed Image prompt block shows the prompt of the current version', () => {
  const { rerender } = panel(
    makeShot({ characters: ['claire'], action: 'Claire sits', setting: 'Rooftop' }),
  );

  const block = screen.getByText('Image prompt').closest('details')!;

  expect(block.open).toBe(false);
  expect(block.textContent).toContain('grey suit, white shirt');
  expect(block.textContent).toContain('Claire sits');

  rerender(
    <ShotPanel
      shot={makeShot({ characters: ['claire'], action: 'Claire stands', version: 2 })}
      refresh={vi.fn()}
    />,
  );

  expect(block.textContent).toContain('Claire stands');
});

test('hovering a cast chip shows who the character is', async () => {
  panel(makeShot({ characters: ['maya'] }));
  fireEvent.mouseOver(screen.getByText('Maya'));

  expect(
    await screen.findByText('28, long dark wavy hair, brown eyes; red silk slip dress'),
  ).toBeTruthy();
});

test('details are read-only until Edit; Cancel goes back', () => {
  panel(makeShot({ action: 'Claire sits', status: 'done', takes: [makeTake()] }));
  expect(screen.getByText('Claire sits')).toBeTruthy();
  expect(screen.queryByLabelText('Action')).toBeNull();
  fireEvent.click(button('Edit'));
  expect((screen.getByLabelText('Action') as HTMLTextAreaElement).value).toBe('Claire sits');
  fireEvent.click(button('Cancel'));
  expect(screen.queryByLabelText('Action')).toBeNull();
});

test('a failed take is explained above the details, naming a take that can be approved', () => {
  panel(
    makeShot({
      status: 'error',
      takes: [
        makeTake({ id: 'a' }),
        makeTake({ id: 'b', status: 'error', imageUrl: null, error: 'provider unavailable' }),
      ],
    }),
  );

  expect(
    screen.getByText('Take 2 failed: provider unavailable. Take 1 can be approved.'),
  ).toBeTruthy();
});

test('← and → step through shots, but not while typing', () => {
  const onPrev = vi.fn();
  const onNext = vi.fn();

  render(
    <ShotPanel
      shot={makeShot({ status: 'done', takes: [makeTake()] })}
      refresh={vi.fn()}
      nav={{ total: 9, onPrev, onNext }}
    />,
  );

  fireEvent.keyDown(window, { key: 'ArrowRight' });
  fireEvent.keyDown(window, { key: 'ArrowLeft' });
  expect(onNext).toHaveBeenCalledTimes(1);
  expect(onPrev).toHaveBeenCalledTimes(1);
  fireEvent.click(button('Edit'));
  fireEvent.keyDown(screen.getByLabelText('Action'), { key: 'ArrowRight' });
  expect(onNext).toHaveBeenCalledTimes(1);
});
