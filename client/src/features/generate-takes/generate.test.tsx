import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiError, generate } from '../../shared/api';
import { writeShotDraft } from '../../shared/lib';
import { makeShot } from '../../shared/testing';
import { GenerateAll, GenerateTake, RetryFailed } from './index';

vi.mock('../../shared/api', async (orig) => ({
  ...(await orig<typeof import('../../shared/api')>()),
  generate: vi.fn(),
}));

const generateMock = vi.mocked(generate);

beforeEach(() => {
  generateMock.mockReset();
});

describe('GenerateAll', () => {
  const shots = [
    makeShot({ id: 'a', status: 'not_started' }),
    makeShot({ id: 'b', status: 'done' }),
    makeShot({ id: 'c', status: 'not_started' }),
  ];

  test('counts shots without takes and sends exactly those', async () => {
    generateMock.mockResolvedValue({ enqueued: 2 });
    const refresh = vi.fn().mockResolvedValue(undefined);

    render(<GenerateAll shots={shots} refresh={refresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate all (2)' }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(generateMock).toHaveBeenCalledWith(['a', 'c'], 'all');
  });

  test('is disabled when every shot already has takes', () => {
    render(<GenerateAll shots={[makeShot({ status: 'done' })]} refresh={vi.fn()} />);

    expect(
      (screen.getByRole('button', { name: 'Generate all (0)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});

describe('GenerateTake', () => {
  test('requests one more take for this shot', async () => {
    generateMock.mockResolvedValue({ enqueued: 1 });
    const refresh = vi.fn().mockResolvedValue(undefined);

    render(<GenerateTake shot={makeShot({ id: 'x', status: 'error' })} refresh={refresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate new take' }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(generateMock).toHaveBeenCalledWith(['x'], 'one');
  });

  test('is disabled while the shot has a queued or generating take', () => {
    render(<GenerateTake shot={makeShot({ status: 'generating' })} refresh={vi.fn()} />);

    expect(
      (screen.getByRole('button', { name: 'Generate new take' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  test('is disabled with a hint while the shot has a local draft', async () => {
    writeShotDraft('x', { baseVersion: 1, action: 'Changed', line: null });
    render(<GenerateTake shot={makeShot({ id: 'x', status: 'done' })} refresh={vi.fn()} />);

    expect(
      (screen.getByRole('button', { name: 'Generate new take' }) as HTMLButtonElement).disabled,
    ).toBe(true);

    fireEvent.mouseOver(screen.getByRole('button', { name: 'Generate new take' }).parentElement!);
    expect(await screen.findByText('Save or discard changes first')).toBeTruthy();
  });

  test('shows the server message when the request fails', async () => {
    generateMock.mockRejectedValue(new ApiError(400, 'Nope'));
    render(<GenerateTake shot={makeShot()} refresh={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate new take' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Nope');
  });
});

describe('RetryFailed', () => {
  const shots = [
    makeShot({ id: 'a', status: 'error' }),
    makeShot({ id: 'b', status: 'done' }),
    makeShot({ id: 'c', status: 'error' }),
    makeShot({ id: 'd', status: 'not_started' }),
  ];

  test('counts failed shots and sends exactly those in retry mode', async () => {
    generateMock.mockResolvedValue({ enqueued: 2 });
    const refresh = vi.fn().mockResolvedValue(undefined);

    render(<RetryFailed shots={shots} refresh={refresh} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry failed (2)' }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(generateMock).toHaveBeenCalledWith(['a', 'c'], 'retry');
  });

  test('is disabled when nothing failed', () => {
    render(<RetryFailed shots={[makeShot({ status: 'done' })]} refresh={vi.fn()} />);

    expect(
      (screen.getByRole('button', { name: 'Retry failed (0)' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
