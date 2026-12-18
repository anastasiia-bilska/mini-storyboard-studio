import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { writeShotDraft } from '../../shared/lib';
import { makeShot, makeTake } from '../../shared/testing';
import { ShotList } from './index';

const shots = [
  makeShot({ id: 'a', n: 1, status: 'done', approvedTakeId: 't1', takes: [makeTake()] }),
  makeShot({ id: 'b', n: 2, status: 'error', takes: [makeTake({ id: 't2', status: 'error' })] }),
  makeShot({ id: 'c', n: 3, status: 'not_started' }),
];

test('one listitem per shot with its number, status and approval mark', () => {
  render(<ShotList shots={shots} selectedId="a" onSelect={vi.fn()} />);
  const rows = screen.getAllByRole('listitem');

  expect(rows).toHaveLength(3);
  expect(within(rows[0]).getByText('Shot 1')).toBeTruthy();
  expect(within(rows[0]).getByText(/Approved/)).toBeTruthy();
  expect(within(rows[1]).getByText('Failed')).toBeTruthy();
  expect(within(rows[1]).queryByText(/Approved/)).toBeNull();
  expect(within(rows[2]).getByText('Not started')).toBeTruthy();
});

test('clicking a row selects its shot; the selected row is marked', () => {
  const onSelect = vi.fn();

  render(<ShotList shots={shots} selectedId="a" onSelect={onSelect} />);
  fireEvent.click(screen.getByRole('button', { name: 'Open shot 2' }));
  expect(onSelect).toHaveBeenCalledWith('b');

  expect(screen.getByRole('button', { name: 'Open shot 1' }).getAttribute('aria-current')).toBe(
    'true',
  );

  expect(
    screen.getByRole('button', { name: 'Open shot 2' }).getAttribute('aria-current'),
  ).toBeNull();
});

test('row buttons are named by shot number only, so they never look like the Approve button', () => {
  render(<ShotList shots={shots} selectedId="a" onSelect={vi.fn()} />);
  expect(screen.queryByRole('button', { name: /approve/i })).toBeNull();
  expect(screen.getByRole('button', { name: 'Open shot 1' })).toBeTruthy();
});

test('the row text keeps the shot number a separate word from the duration', () => {
  render(<ShotList shots={shots} selectedId="a" onSelect={vi.fn()} />);
  expect(screen.getAllByRole('listitem')[1].textContent).toMatch(/\bShot 2\b/);
});

test('every row has a thumbnail slot: the approved image, or a placeholder', () => {
  const { container } = render(<ShotList shots={shots} selectedId="a" onSelect={vi.fn()} />);
  const slots = screen.getAllByTestId('thumb');

  expect(slots).toHaveLength(3);
  expect(slots[0].querySelector('img')?.getAttribute('src')).toBe('https://img.test/t1.png');
  expect(slots[1].querySelector('img')).toBeNull();
  expect(container.querySelectorAll('img')).toHaveLength(1);
});

test('the row shows the model title, or else the whole action (clamped by CSS)', () => {
  render(
    <ShotList
      shots={[
        makeShot({ id: 'a', n: 1, title: 'Maya waits', action: 'Maya waits at a corner table' }),
        makeShot({ id: 'b', n: 2, title: null, action: 'Claire arrives out of breath, sits' }),
      ]}
      selectedId="a"
      onSelect={vi.fn()}
    />,
  );

  const rows = screen.getAllByRole('listitem');

  expect(within(rows[0]).getByText('Maya waits')).toBeTruthy();
  expect(within(rows[1]).getByText('Claire arrives out of breath, sits')).toBeTruthy();
  expect(within(rows[1]).getByText('Shot 2')).toBeTruthy();
});

test('a row with a local draft says so', () => {
  writeShotDraft('b', { baseVersion: 1, action: 'Changed', line: null });
  render(<ShotList shots={shots} selectedId="a" onSelect={vi.fn()} />);
  const rows = screen.getAllByRole('listitem');

  expect(within(rows[1]).getByText('Unsaved draft')).toBeTruthy();
  expect(within(rows[0]).queryByText('Unsaved draft')).toBeNull();
});

test('To review hides approved shots; the footer counts both', () => {
  render(
    <ShotList
      shots={[makeShot({ id: 'a', n: 1, approvedTakeId: 't' }), makeShot({ id: 'b', n: 2 })]}
      selectedId={undefined}
      onSelect={vi.fn()}
    />,
  );

  expect(screen.getByText('1 approved · 1 to review')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'To review' }));
  expect(screen.queryByRole('button', { name: 'Open shot 1' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Open shot 2' })).toBeTruthy();
});

test('in reorder mode, Move down saves the new order of all shot ids', async () => {
  const onReorder = vi.fn().mockResolvedValue(undefined);

  render(<ShotList shots={shots} selectedId="a" onSelect={vi.fn()} onReorder={onReorder} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reorder shots' }));
  expect(screen.getByText('Drag a shot or use the move buttons')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Move shot 1 down' }));
  expect(onReorder).toHaveBeenCalledWith(['b', 'a', 'c']);

  expect(
    (screen.getByRole('button', { name: 'Move shot 1 up' }) as HTMLButtonElement).disabled,
  ).toBe(true);
});
