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
  expect(screen.getByText('Rooftop table')).toBeTruthy();
  expect(screen.getByRole('img', { name: 'Take 1' }).getAttribute('src')).toBe(
    'https://img.test/x.png',
  );
});

test('a failed take says what to do and keeps Approve off', () => {
  panel(
    makeShot({
      status: 'error',
      takes: [makeTake({ status: 'error', imageUrl: null, error: 'Generation failed' })],
    }),
  );
  expect(screen.getByText('Generation failed — generate a new take')).toBeTruthy();
  expect(button('Approve').disabled).toBe(true);
  expect(button('Generate new take').disabled).toBe(false);
});

test('a take from before an edit is marked and cannot be approved', () => {
  panel(makeShot({ status: 'done', takes: [makeTake({ beforeEdit: true })] }));
  expect(screen.getByText('Before edit')).toBeTruthy();
  expect(button('Approve').disabled).toBe(true);
});

test('while generating, editing is locked and a new take cannot be requested', () => {
  panel(
    makeShot({
      status: 'generating',
      takes: [makeTake({ status: 'generating', imageUrl: null, startedAt: Date.now() })],
    }),
  );
  expect(button('Generate new take').disabled).toBe(true);
  expect((screen.getByLabelText('Action') as HTMLTextAreaElement).readOnly).toBe(true);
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
  expect(screen.getByText('close up')).toBeTruthy();
});
