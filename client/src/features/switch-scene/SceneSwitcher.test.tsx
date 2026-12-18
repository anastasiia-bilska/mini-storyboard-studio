import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { SceneSwitcher } from './index';

const scenes = [
  { id: 'b', title: 'Garden', shots: 1, approved: 0 },
  { id: 'a', title: 'Rooftop restaurant', shots: 9, approved: 3 },
];

const setup = (over = {}) => {
  const props = { scenes, currentId: 'a', onOpen: vi.fn(), onNew: vi.fn(), ...over };

  render(<SceneSwitcher {...props} />);
  fireEvent.click(screen.getByRole('button', { name: 'Scenes' }));

  return props;
};

test('the dialog lists every scene with its title and progress', () => {
  setup();
  const dialog = screen.getByRole('dialog', { name: 'Scenes' });
  const rows = within(dialog).getAllByRole('listitem');

  expect(rows).toHaveLength(2);
  expect(within(rows[0]).getByText('Garden')).toBeTruthy();
  expect(within(rows[0]).getByText('1 shot · 0 approved')).toBeTruthy();
  expect(within(rows[1]).getByText('9 shots · 3 approved')).toBeTruthy();
});

test('the open scene is marked', () => {
  setup();

  expect(
    screen.getByRole('button', { name: /Rooftop restaurant/ }).getAttribute('aria-current'),
  ).toBe('true');

  expect(screen.getByRole('button', { name: /Garden/ }).getAttribute('aria-current')).toBeNull();
});

test('choosing a scene opens it and closes the dialog', async () => {
  const { onOpen } = setup();

  fireEvent.click(screen.getByRole('button', { name: /Garden/ }));
  expect(onOpen).toHaveBeenCalledWith('b');
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('New scene starts a new scene and closes the dialog', async () => {
  const { onNew } = setup();

  fireEvent.click(screen.getByRole('button', { name: 'New scene' }));
  expect(onNew).toHaveBeenCalled();
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
});

test('while closed the dialog adds nothing to the page', () => {
  render(<SceneSwitcher scenes={scenes} currentId="a" onOpen={vi.fn()} onNew={vi.fn()} />);
  expect(screen.queryAllByRole('listitem')).toHaveLength(0);
});
