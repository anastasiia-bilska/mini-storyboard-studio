import { expect, test } from 'vitest';
import { CHARACTERS } from '@studio/shared';
import { PROMPT_VERSION, buildSystemPrompt } from './prompt';

test('the prompt asks for the optional fields and a new setting after a time jump', () => {
  const prompt = buildSystemPrompt(CHARACTERS);

  expect(prompt).toContain('title');
  expect(prompt).toContain('close_up');
  expect(prompt).toMatch(/setting.*LATER/s);
});

test('the prompt version is a short hash of the prompt templates (ADR-033)', () => {
  expect(PROMPT_VERSION).toMatch(/^[0-9a-f]{8}$/);
});
