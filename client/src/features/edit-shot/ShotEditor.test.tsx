import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiError, patchShot } from '../../shared/api';
import { makeShot } from '../../shared/testing';
import { ShotEditor } from './index';

vi.mock('../../shared/api', async (orig) => ({
  ...(await orig<typeof import('../../shared/api')>()),
  patchShot: vi.fn(),
}));
const patchMock = vi.mocked(patchShot);
beforeEach(() => {
  patchMock.mockReset();
});

const shot = makeShot({
  id: 's1',
  version: 3,
  duration: 4,
  action: 'Claire sits',
  line: { speaker: 'claire', text: 'Hello there' },
});
const field = (label: string) => screen.getByLabelText(label) as HTMLTextAreaElement;
const save = () => screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement;
const type = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });

describe('ShotEditor', () => {
  test('shows the stored action and line and nothing to save yet', () => {
    render(<ShotEditor shot={shot} locked={false} refresh={vi.fn()} />);
    expect(field('Action').value).toBe('Claire sits');
    expect(field('Line').value).toBe('Hello there');
    expect(save().disabled).toBe(true);
  });

  test('saves with the version the shot had and refreshes', async () => {
    patchMock.mockResolvedValue({ ok: true });
    const refresh = vi.fn().mockResolvedValue(undefined);
    render(<ShotEditor shot={shot} locked={false} refresh={refresh} />);
    type('Action', 'Claire stands');
    type('Line', 'Hi');
    fireEvent.click(save());
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(patchMock).toHaveBeenCalledWith('s1', {
      baseVersion: 3,
      action: 'Claire stands',
      line: { speaker: 'claire', text: 'Hi' },
    });
  });

  test('a line over the word limit is explained under the field and blocks saving', () => {
    render(<ShotEditor shot={shot} locked={false} refresh={vi.fn()} />);
    type('Line', Array.from({ length: 18 }, () => 'word').join(' '));
    expect(screen.getByText('18 words; maximum 10')).toBeTruthy();
    expect(save().disabled).toBe(true);
  });

  test('an empty action cannot be saved', () => {
    render(<ShotEditor shot={shot} locked={false} refresh={vi.fn()} />);
    type('Action', '  ');
    expect(screen.getByText('Action is required')).toBeTruthy();
    expect(save().disabled).toBe(true);
  });

  test('while a take is active the fields are read-only with a hint and no save', () => {
    render(<ShotEditor shot={shot} locked refresh={vi.fn()} />);
    expect(field('Action').readOnly).toBe(true);
    expect(field('Line').readOnly).toBe(true);
    expect(screen.getByText('Editing is available after generation finishes')).toBeTruthy();
    expect(save().disabled).toBe(true);
  });

  test('a conflict from the server is shown next to the button and the draft stays', async () => {
    patchMock.mockRejectedValue(
      new ApiError(409, 'Editing is available after generation finishes'),
    );
    render(<ShotEditor shot={shot} locked={false} refresh={vi.fn()} />);
    type('Action', 'Claire stands');
    fireEvent.click(save());
    expect((await screen.findByRole('alert')).textContent).toContain('Editing is available');
    expect(field('Action').value).toBe('Claire stands');
  });

  test('a poll that brings the same shot does not overwrite what is being typed', () => {
    const { rerender } = render(<ShotEditor shot={shot} locked={false} refresh={vi.fn()} />);
    type('Action', 'Half typed');
    rerender(<ShotEditor shot={{ ...shot }} locked={false} refresh={vi.fn()} />);
    expect(field('Action').value).toBe('Half typed');
  });

  test('a shot without dialogue has no Line field', () => {
    render(<ShotEditor shot={makeShot({ line: null })} locked={false} refresh={vi.fn()} />);
    expect(screen.queryByLabelText('Line')).toBeNull();
  });
});
