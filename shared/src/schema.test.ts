import { expect, test } from 'vitest';
import { LlmResponseSchema } from './schema';

const raw = { n: 1, duration: 4, characters: ['claire'], action: 'Claire sits', line: null };

test('missing extras defaults to []', () => {
  expect(LlmResponseSchema.parse({ shots: [raw] }).shots[0].extras).toEqual([]);
});

test('duration as a string is a parse error', () => {
  expect(LlmResponseSchema.safeParse({ shots: [{ ...raw, duration: '4' }] }).success).toBe(false);
});

test('an action of only spaces is a parse error', () => {
  expect(LlmResponseSchema.safeParse({ shots: [{ ...raw, action: '   ' }] }).success).toBe(false);
});

test('a line of only spaces is a parse error', () => {
  const line = { speaker: 'claire', text: '  ' };
  expect(LlmResponseSchema.safeParse({ shots: [{ ...raw, line }] }).success).toBe(false);
});
