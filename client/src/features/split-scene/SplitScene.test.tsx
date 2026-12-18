import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { EXAMPLE_SCENE, type BoardSnapshot } from '@studio/shared';
import { ApiError, createScene, resplitScene } from '../../shared/api';
import { SplitScene } from './SplitScene';

vi.mock('../../shared/api', async (orig) => ({
  ...(await orig<typeof import('../../shared/api')>()),
  createScene: vi.fn(),
  resplitScene: vi.fn(),
}));

const createSceneMock = vi.mocked(createScene);
const resplitSceneMock = vi.mocked(resplitScene);

const board = (over: Partial<BoardSnapshot> = {}): BoardSnapshot => ({
  llmConfigured: true,
  scenes: [],
  scene: null,
  shots: [],
  progress: { approved: 0, total: 0 },
  counts: { queued: 0, generating: 0, failed: 0 },
  ...over,
});

const failedBoard = (): BoardSnapshot =>
  board({
    scene: {
      id: 's1',
      text: 'EXT. ROOFTOP',
      split: {
        status: 'failed',
        failure: 'Validation failed',
        attempts: [{ n: 3, errors: ['Shot 3: bad'], tokens: 10, ms: 5 }],
        currentAttempt: 3,
      },
    },
  });

const setup = (board: BoardSnapshot) => {
  const onSceneCreated = vi.fn();
  const refresh = vi.fn().mockResolvedValue(undefined);

  render(<SplitScene board={board} onSceneCreated={onSceneCreated} refresh={refresh} />);

  return { onSceneCreated, refresh };
};

const field = () => screen.getByLabelText('Scene text') as HTMLTextAreaElement;
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;

beforeEach(() => {
  createSceneMock.mockReset();
  resplitSceneMock.mockReset();
});

describe('SplitScene', () => {
  test('Split into shots is disabled until there is text', () => {
    setup(board());
    expect(button('Split into shots').disabled).toBe(true);
    fireEvent.change(field(), { target: { value: 'EXT. ROOFTOP' } });
    expect(button('Split into shots').disabled).toBe(false);
  });

  test('Use example fills the field with the TZ scene', () => {
    setup(board());
    fireEvent.click(button('Use example'));
    expect(field().value).toBe(EXAMPLE_SCENE);
  });

  test('Split into shots sends the text and reports the new scene id', async () => {
    createSceneMock.mockResolvedValue({ sceneId: 's9' });
    const { onSceneCreated } = setup(board());

    fireEvent.change(field(), { target: { value: 'EXT. ROOFTOP' } });
    fireEvent.click(button('Split into shots'));
    await vi.waitFor(() => expect(onSceneCreated).toHaveBeenCalledWith('s9'));
    expect(createSceneMock).toHaveBeenCalledWith('EXT. ROOFTOP');
  });

  test('a rejected command shows the server message', async () => {
    createSceneMock.mockRejectedValue(new ApiError(400, 'Scene text is too long', undefined));
    setup(board());
    fireEvent.change(field(), { target: { value: 'x' } });
    fireEvent.click(button('Split into shots'));
    expect((await screen.findByRole('alert')).textContent).toContain('Scene text is too long');
  });

  test('without a key the button is disabled', () => {
    setup(board({ llmConfigured: false }));
    fireEvent.change(field(), { target: { value: 'x' } });
    expect(button('Split into shots').disabled).toBe(true);
  });

  test('while a split is running the field and button are locked', () => {
    setup(
      board({
        scene: {
          id: 's1',
          text: 'EXT. ROOFTOP',
          split: { status: 'running', failure: null, attempts: [], currentAttempt: 1 },
        },
      }),
    );

    expect(field().disabled).toBe(true);
    expect(field().value).toBe('EXT. ROOFTOP');
    expect(button('Split into shots').disabled).toBe(true);
  });

  test('after a failure the text comes back and Try again re-splits the stored scene', async () => {
    resplitSceneMock.mockResolvedValue({});
    const { refresh } = setup(failedBoard());

    expect(field().value).toBe('EXT. ROOFTOP');
    fireEvent.click(button('Try again'));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(resplitSceneMock).toHaveBeenCalledWith('s1');
    expect(createSceneMock).not.toHaveBeenCalled();
  });

  test('Try again re-splits when only surrounding whitespace was added (the server stores trimmed text)', async () => {
    resplitSceneMock.mockResolvedValue({});
    const { refresh } = setup(failedBoard());

    fireEvent.change(field(), { target: { value: 'EXT. ROOFTOP\n' } });
    fireEvent.click(button('Try again'));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(resplitSceneMock).toHaveBeenCalledWith('s1');
    expect(createSceneMock).not.toHaveBeenCalled();
  });

  test('Try again with edited text creates a new scene instead', async () => {
    createSceneMock.mockResolvedValue({ sceneId: 's2' });
    const { onSceneCreated } = setup(failedBoard());

    fireEvent.change(field(), { target: { value: 'EXT. ROOFTOP, fixed' } });
    fireEvent.click(button('Try again'));
    await vi.waitFor(() => expect(onSceneCreated).toHaveBeenCalledWith('s2'));
    expect(createSceneMock).toHaveBeenCalledWith('EXT. ROOFTOP, fixed');
    expect(resplitSceneMock).not.toHaveBeenCalled();
  });
});

describe('SplitScene draft (ADR-004)', () => {
  test('the typed scene text is restored after a reload', () => {
    const first = render(<SplitScene board={board()} onSceneCreated={vi.fn()} refresh={vi.fn()} />);

    fireEvent.change(field(), { target: { value: 'INT. KITCHEN' } });
    first.unmount();

    setup(board());
    expect(field().value).toBe('INT. KITCHEN');
  });

  test('a successful split clears the draft; a failed one keeps it', async () => {
    createSceneMock.mockRejectedValueOnce(new Error('Failed to fetch'));
    setup(board());
    fireEvent.change(field(), { target: { value: 'INT. KITCHEN' } });
    fireEvent.click(button('Split into shots'));
    await screen.findByText('Failed to fetch');
    expect(localStorage.getItem('draft:new-scene')).toBe('INT. KITCHEN');

    createSceneMock.mockResolvedValueOnce({ sceneId: 'n1' });
    fireEvent.click(button('Split into shots'));
    await vi.waitFor(() => expect(localStorage.getItem('draft:new-scene')).toBeNull());
  });

  test('the New scene draft does not show under another scene', () => {
    localStorage.setItem('draft:new-scene', 'INT. KITCHEN');
    setup(failedBoard());
    expect(field().value).toBe('EXT. ROOFTOP');
  });

  test('an edit of a failed scene is kept for that scene only', () => {
    const first = render(
      <SplitScene board={failedBoard()} onSceneCreated={vi.fn()} refresh={vi.fn()} />,
    );

    fireEvent.change(field(), { target: { value: 'EXT. ROOFTOP, FIXED' } });
    first.unmount();

    setup(failedBoard());
    expect(field().value).toBe('EXT. ROOFTOP, FIXED');
    cleanup();
    setup(board());
    expect(field().value).toBe('');
  });
});
