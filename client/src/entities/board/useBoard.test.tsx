import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BoardSnapshot } from '@studio/shared';
import { getBoard } from '../../shared/api';
import { useBoard } from './useBoard';

vi.mock('../../shared/api', () => ({ getBoard: vi.fn() }));

const snapshot = (approved: number): BoardSnapshot => ({
  llmConfigured: true,
  scenes: [],
  scene: null,
  shots: [],
  progress: { approved, total: 9 },
  counts: { queued: 0, generating: 0, failed: 0 },
});

const getBoardMock = vi.mocked(getBoard);

// Lets pending promise callbacks run without moving the fake clock.
const flush = () => act(async () => {});

beforeEach(() => {
  vi.useFakeTimers();
  getBoardMock.mockReset();
});

afterEach(() => vi.useRealTimers());

describe('useBoard', () => {
  test('loads the board on mount and then every 1500 ms', async () => {
    getBoardMock.mockResolvedValue(snapshot(0));
    const { result } = renderHook(() => useBoard(null));

    await flush();
    expect(result.current.board?.progress.approved).toBe(0);
    expect(getBoardMock).toHaveBeenCalledTimes(1);

    getBoardMock.mockResolvedValue(snapshot(3));
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(getBoardMock).toHaveBeenCalledTimes(2);
    expect(result.current.board?.progress.approved).toBe(3);
  });

  test('passes the scene id to the request and reloads when it changes', async () => {
    getBoardMock.mockResolvedValue(snapshot(0));
    const { rerender } = renderHook(({ id }) => useBoard(id), { initialProps: { id: 'a' } });

    await flush();
    expect(getBoardMock).toHaveBeenLastCalledWith('a');
    rerender({ id: 'b' });
    await flush();
    expect(getBoardMock).toHaveBeenLastCalledWith('b');
  });

  test('a failed request sets offline, keeps the last board and polling continues until it recovers', async () => {
    getBoardMock.mockResolvedValue(snapshot(2));
    const { result } = renderHook(() => useBoard(null));

    await flush();
    expect(result.current.offline).toBe(false);

    getBoardMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(result.current.offline).toBe(true);
    expect(result.current.board?.progress.approved).toBe(2);

    getBoardMock.mockResolvedValue(snapshot(4));
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(result.current.offline).toBe(false);
    expect(result.current.board?.progress.approved).toBe(4);
  });

  test('refresh() fetches right away without waiting for the next tick', async () => {
    getBoardMock.mockResolvedValue(snapshot(0));
    const { result } = renderHook(() => useBoard(null));

    await flush();

    getBoardMock.mockResolvedValue(snapshot(1));
    await act(() => result.current.refresh());
    expect(result.current.board?.progress.approved).toBe(1);
  });

  test('a slow older response does not overwrite a newer one', async () => {
    let resolveSlow!: (snapshot: BoardSnapshot) => void;

    getBoardMock.mockReturnValueOnce(new Promise((resolve) => (resolveSlow = resolve)));
    const { result } = renderHook(() => useBoard(null));

    getBoardMock.mockResolvedValue(snapshot(5));
    await act(() => result.current.refresh());
    expect(result.current.board?.progress.approved).toBe(5);

    await act(async () => resolveSlow(snapshot(1)));
    expect(result.current.board?.progress.approved).toBe(5);
  });

  test('stops polling after unmount', async () => {
    getBoardMock.mockResolvedValue(snapshot(0));
    const { unmount } = renderHook(() => useBoard(null));

    await flush();
    unmount();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(getBoardMock).toHaveBeenCalledTimes(1);
  });
});
