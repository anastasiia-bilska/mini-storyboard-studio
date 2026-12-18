import { render, screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { Attempt, BoardSnapshot } from '@studio/shared';
import { SplitStatus } from './SplitStatus';

type Scene = NonNullable<BoardSnapshot['scene']>;

const attempt = (
  attemptNumber: number,
  errors: string[],
  tokens: number | null = 100,
): Attempt => ({
  n: attemptNumber,
  errors,
  tokens,
  ms: 10,
});

const scene = (split: Partial<Scene['split']>): Scene => ({
  id: 's1',
  text: 'EXT. ROOFTOP',
  split: { status: 'running', attempts: [], failure: null, currentAttempt: 1, ...split },
});

const show = (scene: Scene | null, llmConfigured = true) =>
  render(<SplitStatus scene={scene} llmConfigured={llmConfigured} />);

describe('SplitStatus', () => {
  test('renders nothing for an empty board with a key', () => {
    const { container } = show(null);

    expect(container.textContent).toBe('');
  });

  test('without a key it explains where to put it', () => {
    show(null, false);
    expect(screen.getByText(/GEMINI_API_KEY/)).toBeTruthy();
    expect(screen.getByText(/\.env/)).toBeTruthy();
  });

  test('first attempt in progress is a plain split, not a correction', () => {
    show(scene({ status: 'running', currentAttempt: 1 }));
    expect(screen.getByText('AI is splitting the scene into shots…')).toBeTruthy();
  });

  test('a later attempt in progress says the response is being corrected', () => {
    show(scene({ status: 'running', currentAttempt: 2, attempts: [attempt(1, ['Shot 3: bad'])] }));
    expect(screen.getByText('AI is correcting the response · attempt 2 of 3')).toBeTruthy();
  });

  test('validation failure lists the issues of the last attempt and keeps earlier attempts collapsed', () => {
    show(
      scene({
        status: 'failed',
        failure: 'Validation failed',
        attempts: [
          attempt(1, ['Shot 1: first']),
          attempt(2, ['Shot 2: second']),
          attempt(3, ['Shot 3: duration is 8s; allowed range is 2–6s', 'Shot 6: too long']),
        ],
      }),
    );

    expect(screen.getByText('Validation failed · attempt 3 of 3')).toBeTruthy();
    expect(screen.getByText('Shot 3: duration is 8s; allowed range is 2–6s')).toBeTruthy();
    expect(screen.getByText('Shot 6: too long')).toBeTruthy();
    expect(screen.getByText(/No invalid shots were added/)).toBeTruthy();
    // Earlier attempts live inside <details>, so they are in the DOM but collapsed.
    expect(screen.getByText('Shot 1: first').closest('details')).not.toBeNull();

    expect(
      screen.getByText('Shot 3: duration is 8s; allowed range is 2–6s').closest('details'),
    ).toBeNull();
  });

  test('a failed LLM call shows its reason as is', () => {
    show(
      scene({
        status: 'failed',
        failure: 'LLM call failed: timeout after 30 s',
        attempts: [attempt(1, ['timeout after 30 s'], null)],
      }),
    );

    expect(screen.getByText('LLM call failed: timeout after 30 s')).toBeTruthy();
  });

  test('success shows the attempt summary with earlier issues behind a disclosure', () => {
    show(
      scene({
        status: 'done',
        attempts: [attempt(1, ['Shot 2: Action is required'], 700), attempt(2, [], 930)],
      }),
    );

    expect(screen.getByText('Split on attempt 2 of 3 · 1 issue fixed · 1630 tokens')).toBeTruthy();
    expect(screen.getByText('Shot 2: Action is required').closest('details')).not.toBeNull();
  });

  test('success on the first attempt has no disclosure', () => {
    const { container } = show(scene({ status: 'done', attempts: [attempt(1, [], 812)] }));

    expect(screen.getByText('Split on attempt 1 of 3 · 812 tokens')).toBeTruthy();
    expect(container.querySelector('details')).toBeNull();
  });

  test('a finished split without NAME: lines tells that the dialogue check was skipped', () => {
    show(scene({ status: 'done', attempts: [attempt(1, [])], dialogueCheck: 'skipped' }));
    expect(screen.getByText('No NAME: line dialogue found — dialogue check skipped')).toBeTruthy();
  });

  test('a split skipped because of an unreadable speaker line names that reason', () => {
    show(scene({ status: 'done', attempts: [attempt(1, [])], dialogueCheck: 'unreadable' }));

    expect(
      screen.getByText('A speaker line is not in NAME: format — dialogue check skipped'),
    ).toBeTruthy();

    expect(screen.queryByText(/No NAME: line dialogue found/)).toBeNull();
  });

  test('a split skipped because a speaker is not a character names that speaker (ADR-028)', () => {
    show({
      ...scene({ status: 'done', attempts: [attempt(1, [])], dialogueCheck: 'unknown_speaker' }),
      text: 'CLAIRE: Sit.\n\nJOHN: Hi.',
    });

    expect(
      screen.getByText('JOHN is not in the character list — dialogue check skipped'),
    ).toBeTruthy();
  });

  test('a checked split shows no dialogue note', () => {
    show(scene({ status: 'done', attempts: [attempt(1, [])], dialogueCheck: 'ok' }));
    expect(screen.queryByText(/dialogue check skipped/)).toBeNull();
  });
});
