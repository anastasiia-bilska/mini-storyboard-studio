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

test('an unknown shot_type is dropped without an error', () => {
  const shot = LlmResponseSchema.parse({ shots: [{ ...raw, shot_type: 'drone' }] }).shots[0];

  expect(shot.shot_type).toBeUndefined();
});

test('valid optional fields are kept and wrong-typed ones are dropped', () => {
  const kept = LlmResponseSchema.parse({
    shots: [{ ...raw, title: 'Claire arrives', shot_type: 'close_up', setting: 'Rooftop, night' }],
  }).shots[0];

  expect(kept).toMatchObject({
    title: 'Claire arrives',
    shot_type: 'close_up',
    setting: 'Rooftop, night',
  });

  const dropped = LlmResponseSchema.parse({ shots: [{ ...raw, title: 42, setting: ['x'] }] })
    .shots[0];

  expect(dropped.title).toBeUndefined();
  expect(dropped.setting).toBeUndefined();
});
