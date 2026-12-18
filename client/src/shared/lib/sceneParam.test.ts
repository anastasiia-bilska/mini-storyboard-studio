import { expect, test } from 'vitest';
import { readSceneParam, writeSceneParam } from './sceneParam';

test('the current scene is kept in ?scene=<id> and read back', () => {
  expect(readSceneParam()).toBeNull();
  writeSceneParam('abc');
  expect(window.location.search).toBe('?scene=abc');
  expect(readSceneParam()).toBe('abc');
  writeSceneParam(null);
  expect(window.location.search).toBe('');
  expect(readSceneParam()).toBeNull();
});
