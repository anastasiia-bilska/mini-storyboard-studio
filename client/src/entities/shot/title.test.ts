import { expect, test } from 'vitest';
import { makeShot } from '../../shared/testing';
import { shotTitle } from './title';

test('uses the title from the model', () => {
  expect(shotTitle(makeShot({ title: 'Claire arrives' }))).toBe('Claire arrives');
});

test('without a title, the first four words of the action', () => {
  const shot = makeShot({ title: null, action: 'Claire arrives out of breath and sits down' });
  expect(shotTitle(shot)).toBe('Claire arrives out of');
});

test('a blank title counts as missing', () => {
  expect(shotTitle(makeShot({ title: '  ', action: 'Close on Claire' }))).toBe('Close on Claire');
});
