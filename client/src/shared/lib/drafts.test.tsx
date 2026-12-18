import { act, renderHook } from '@testing-library/react';
import { expect, test } from 'vitest';
import { clearShotDraft, readShotDraft, useDraftedShotIds, writeShotDraft } from './drafts';

const draft = { baseVersion: 2, action: 'Claire stands', line: null };

test('a shot draft is stored under draft:shot:<id> and read back', () => {
  writeShotDraft('s1', draft);
  expect(JSON.parse(localStorage.getItem('draft:shot:s1')!)).toEqual(draft);
  expect(readShotDraft('s1')).toEqual(draft);
  clearShotDraft('s1');
  expect(localStorage.getItem('draft:shot:s1')).toBeNull();
});

test('a damaged draft is ignored instead of crashing the editor', () => {
  localStorage.setItem('draft:shot:s1', '{nope');
  expect(readShotDraft('s1')).toBeNull();
  localStorage.setItem('draft:shot:s2', JSON.stringify({ action: 5 }));
  expect(readShotDraft('s2')).toBeNull();

  localStorage.setItem(
    'draft:shot:s3',
    JSON.stringify({ baseVersion: 1, action: 'x', line: { speaker: 'claire', text: 5 } }),
  );

  expect(readShotDraft('s3')).toBeNull();

  localStorage.setItem(
    'draft:shot:s4',
    JSON.stringify({ baseVersion: 1, action: 'x', line: 'hi' }),
  );

  expect(readShotDraft('s4')).toBeNull();
});

test('useDraftedShotIds follows drafts written and cleared while mounted', () => {
  localStorage.setItem('draft:new-scene', 'not a shot');
  const { result } = renderHook(() => useDraftedShotIds());

  expect([...result.current]).toEqual([]);
  act(() => writeShotDraft('a', draft));
  expect([...result.current]).toEqual(['a']);
  act(() => clearShotDraft('a'));
  expect([...result.current]).toEqual([]);
});
