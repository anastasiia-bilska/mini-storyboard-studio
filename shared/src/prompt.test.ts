import { describe, expect, test } from 'vitest';
import { CHARACTERS } from './fixtures';
import { buildImagePrompt } from './prompt';
import type { Shot } from './types';

const shot: Shot = {
  id: 's1',
  sceneId: 'sc1',
  n: 3,
  duration: 4,
  characters: ['claire'],
  extras: ['waiter'],
  action: 'Claire leans in, speaking fast.',
  line: { speaker: 'claire', text: 'Hello' },
  version: 1,
  approvedTakeId: null,
  title: null,
  shotType: 'close_up',
  setting: 'Rooftop restaurant, evening',
};

describe('buildImagePrompt', () => {
  const prompt = buildImagePrompt(shot, CHARACTERS);

  test('describes the characters in the shot from the database: look and outfit', () => {
    expect(prompt).toContain('short ash-blonde bob');
    expect(prompt).toContain('grey suit, white shirt');
    expect(prompt).toContain('Claire');
  });

  test('has the shot type, the setting, the action and the extras', () => {
    expect(prompt).toContain('close up');
    expect(prompt).toContain('Rooftop restaurant, evening');
    expect(prompt).toContain('Claire leans in, speaking fast.');
    expect(prompt).toContain('waiter');
  });

  test('leaves out characters who are not in the shot and does not include the spoken line', () => {
    expect(prompt).not.toContain('red silk slip dress');
    expect(prompt).not.toContain('Hello');
  });

  test('a shot without type, setting or extras has no empty labels', () => {
    const bare = buildImagePrompt(
      { ...shot, shotType: null, setting: null, extras: [] },
      CHARACTERS,
    );

    expect(bare).not.toMatch(/Setting|Shot type|Extras|null/);
  });
});
