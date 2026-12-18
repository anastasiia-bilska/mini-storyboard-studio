import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { BoardSnapshot } from '@studio/shared';
import { getBoard } from '../shared/api';
import { makeShot } from '../shared/testing';
import { App } from './App';

vi.mock('../shared/api', async (orig) => ({
  ...(await orig<typeof import('../shared/api')>()),
  getBoard: vi.fn(),
}));

const getBoardMock = vi.mocked(getBoard);

const scenes = [
  { id: 'b', title: 'Garden', shots: 1, approved: 0 },
  { id: 'a', title: 'Rooftop restaurant', shots: 2, approved: 1 },
];

const snapshot = (id: 'a' | 'b'): BoardSnapshot => ({
  llmConfigured: true,
  scenes,
  scene: {
    id,
    text: id === 'a' ? 'INT. ROOFTOP' : 'INT. GARDEN',
    split: { status: 'done', attempts: [], failure: null, currentAttempt: 1 },
  },
  shots: [makeShot({ id: `${id}1`, sceneId: id, n: 1 })],
  progress: { approved: 0, total: 1 },
  counts: { queued: 0, generating: 0, failed: 0 },
});

beforeEach(() => {
  getBoardMock.mockReset();
  getBoardMock.mockImplementation(async (id) => snapshot(id === 'b' ? 'b' : 'a'));
});

afterEach(() => window.history.replaceState(null, '', '/'));

test('the scene named in the URL is the one that is loaded', async () => {
  window.history.replaceState(null, '', '/?scene=b');
  render(<App />);
  await screen.findByText('1 of 1 shots approved', {}, { timeout: 100 }).catch(() => null);
  await vi.waitFor(() => expect(getBoardMock).toHaveBeenCalledWith('b'));
});

test('choosing a scene in the dialog loads it and writes it to the URL', async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole('button', { name: 'Scenes' }));
  fireEvent.click(screen.getByRole('button', { name: /Garden/ }));
  await vi.waitFor(() => expect(getBoardMock).toHaveBeenCalledWith('b'));
  expect(window.location.search).toBe('?scene=b');
});

test('New scene shows an empty form instead of the board and keeps the open scene in the URL', async () => {
  window.history.replaceState(null, '', '/?scene=a');
  render(<App />);
  await screen.findAllByRole('listitem');
  fireEvent.click(screen.getByRole('button', { name: 'Scenes' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'New scene' }));

  const field = (await screen.findByLabelText('Scene text')) as HTMLTextAreaElement;

  expect(field.value).toBe('');
  await vi.waitFor(() => expect(screen.queryAllByRole('listitem')).toHaveLength(0));
  expect(window.location.search).toBe('?scene=a');
});
