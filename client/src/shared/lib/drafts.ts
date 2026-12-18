import { useMemo, useSyncExternalStore } from 'react';
import type { LlmShot } from '@studio/shared';

// Drafts live in localStorage so a reload loses nothing (ADR-004). A draft exists only while it
// differs from the server's values; callers clear it when the values match again.
// ponytail: abandoned drafts are never cleaned up; localStorage holds ~5 MB per origin
// (≈ 5 000 drafts of ~1 KB). Add a TTL by `updatedAt` if that ever gets close.

export const NEW_SCENE_KEY = 'draft:new-scene';
const SHOT_PREFIX = 'draft:shot:';

export type ShotDraft = { baseVersion: number; action: string; line: LlmShot['line'] };

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener('storage', onChange); // other tabs

  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // storage blocked: the editor still works, it just cannot restore
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // full or blocked: the text stays in the field, only the restore is lost
  }

  emit();
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    // nothing to remove
  }

  emit();
}

// One draft per scene form: `draft:new-scene` for the empty form, `draft:scene:<id>` for the text
// of a failed scene being corrected, so a draft never shows under another scene.
export const sceneDraftKey = (sceneId: string | undefined) =>
  sceneId ? `draft:scene:${sceneId}` : NEW_SCENE_KEY;
export const readSceneDraft = (key: string) => read(key);
export const writeSceneDraft = (key: string, text: string) => write(key, text);

export function readShotDraft(shotId: string): ShotDraft | null {
  const raw = read(SHOT_PREFIX + shotId);

  if (raw === null) return null;

  try {
    const parsed = JSON.parse(raw);
    const line = parsed?.line;

    const lineOk =
      line === null || (typeof line?.speaker === 'string' && typeof line.text === 'string');

    return Number.isInteger(parsed?.baseVersion) && typeof parsed.action === 'string' && lineOk
      ? parsed
      : null;
  } catch {
    return null;
  }
}

export const writeShotDraft = (shotId: string, draft: ShotDraft) =>
  write(SHOT_PREFIX + shotId, JSON.stringify(draft));
export const clearShotDraft = (shotId: string) => clearDraft(SHOT_PREFIX + shotId);

// A joined string is the snapshot: useSyncExternalStore needs a value that compares equal.
function draftedIds(): string {
  try {
    return Object.keys(localStorage)
      .filter((key) => key.startsWith(SHOT_PREFIX))
      .map((key) => key.slice(SHOT_PREFIX.length))
      .sort()
      .join(',');
  } catch {
    return '';
  }
}

/** Ids of the shots that have an unsaved local draft; follows changes while mounted. */
export function useDraftedShotIds(): Set<string> {
  const ids = useSyncExternalStore(subscribe, draftedIds);

  return useMemo(() => new Set(ids ? ids.split(',') : []), [ids]);
}
