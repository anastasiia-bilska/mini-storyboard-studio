import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { SceneName } from './index';

afterEach(() => vi.restoreAllMocks());

test('the pencil turns the name into a field; Enter saves the trimmed name, Escape cancels', async () => {
  const fetchMock = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify({ ok: true })));

  const refresh = vi.fn().mockResolvedValue(undefined);

  render(<SceneName sceneId="s1" title="Rooftop restaurant" refresh={refresh} />);

  fireEvent.click(screen.getByRole('button', { name: 'Rename scene' }));
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Scene name' }), { key: 'Escape' });
  expect(fetchMock).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Rename scene' }));
  const field = screen.getByRole('textbox', { name: 'Scene name' });

  fireEvent.change(field, { target: { value: '  Rooftop dinner ' } });
  fireEvent.keyDown(field, { key: 'Enter' });
  await waitFor(() => expect(refresh).toHaveBeenCalled());

  expect(fetchMock).toHaveBeenCalledWith(
    '/api/scenes/s1',
    expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ title: 'Rooftop dinner' }) }),
  );
});
