import {
  STALE_DRAFT_MESSAGE,
  validateShotEdit,
  type BoardSnapshot,
  type LlmShot,
  type ShotStatus,
  type Take,
} from '@studio/shared';
import type { Db } from './db';

export type Result = { ok: true } | { ok: false; code: 409 | 404 | 400; message: string };

/** A queued or generating take: the shot is busy (no edits, no second take). */
export const hasActiveTake = (takes: Take[]): boolean =>
  takes.some((take) => take.status === 'queued' || take.status === 'generating');

/** Status of the latest take of the current version, or not_started (ADR-016, ADR-027). */
export const shotStatus = (takes: Take[], version: number): ShotStatus =>
  takes.filter((take) => take.shotVersion === version).at(-1)?.status ?? 'not_started';

/** "INT. ROOFTOP RESTAURANT — EVENING" → "Rooftop restaurant"; nothing usable → "Untitled scene · date" (ADR-010). */
export function sceneTitle(text: string, createdAt: number): string {
  // A line ending in a colon is a transition (`FADE IN:`), never the heading.
  const first = text.split('\n').find((line) => line.trim() && !line.trim().endsWith(':')) ?? '';

  const heading = first
    .replace(/^\s*(INT\.?\/EXT|INT|EXT|I\/E)\b\.?/, '')
    .split(/\s+[—–-]\s+/)[0]
    .trim()
    .slice(0, 40);

  if (!heading) return `Untitled scene · ${new Date(createdAt).toISOString().slice(0, 10)}`;

  return heading[0].toUpperCase() + heading.slice(1).toLowerCase();
}

export function getSnapshot(db: Db, sceneId: string | null, llmConfigured: boolean): BoardSnapshot {
  const scenes = db.listScenes().map((scene) => ({
    id: scene.id,
    title: scene.title ?? sceneTitle(scene.text, scene.createdAt),
    shots: scene.shots,
    approved: scene.approved,
  }));

  // An unknown id (a stale ?scene= link) falls back to the latest scene.
  const scene = db.getScene(sceneId ?? '') ?? db.getScene(scenes[0]?.id ?? '');

  const shots = scene
    ? db.listShots(scene.id).map((shot) => {
        const takes = db.listTakes(shot.id);

        return {
          ...shot,
          status: shotStatus(takes, shot.version),
          takes: takes.map((take) => ({ ...take, beforeEdit: take.shotVersion !== shot.version })),
        };
      })
    : [];

  const count = (status: ShotStatus) => shots.filter((shot) => shot.status === status).length;

  return {
    llmConfigured,
    scenes,
    scene,
    shots,
    progress: { approved: shots.filter((shot) => shot.approvedTakeId).length, total: shots.length },
    counts: { queued: count('queued'), generating: count('generating'), failed: count('error') },
  };
}

export function editShot(
  db: Db,
  shotId: string,
  draft: { baseVersion: number; action: string; line: LlmShot['line'] },
): Result {
  const input = {
    ...draft,
    action: draft.action.trim(),
    line: draft.line && { ...draft.line, text: draft.line.text.trim() },
  };

  // Checks and write in one transaction (ADR-003): the UI lock is only a hint.
  return db.tx(() => {
    const shot = db.getShot(shotId);

    if (!shot) return { ok: false, code: 404, message: 'Shot not found' };

    if (hasActiveTake(db.listTakes(shotId))) {
      return { ok: false, code: 409, message: 'Editing is available after generation finishes' };
    }

    if (input.baseVersion !== shot.version)
      return { ok: false, code: 409, message: STALE_DRAFT_MESSAGE };
    if (!input.action) return { ok: false, code: 400, message: 'Action is required' };
    const issues = validateShotEdit(input, shot);

    if (issues.length)
      return { ok: false, code: 400, message: issues.map((issue) => issue.message).join('; ') };

    const unchanged =
      input.action === shot.action && JSON.stringify(input.line) === JSON.stringify(shot.line);

    if (!unchanged)
      db.updateShot(shotId, { action: input.action, line: input.line, version: shot.version + 1 });

    return { ok: true };
  });
}

export function approve(db: Db, shotId: string, takeId: string): Result {
  return db.tx(() => {
    const shot = db.getShot(shotId);
    const take = db.listTakes(shotId).find((take) => take.id === takeId);

    if (!shot || !take) return { ok: false, code: 404, message: 'Take not found' };
    if (take.status !== 'done')
      return { ok: false, code: 400, message: 'Only finished takes can be approved' };
    // A take made before an edit can be approved too: Anya may like the earlier frame more (ADR-031).
    db.setApproval(shotId, takeId);

    return { ok: true };
  });
}

export function removeApproval(db: Db, shotId: string): Result {
  if (!db.getShot(shotId)) return { ok: false, code: 404, message: 'Shot not found' };
  db.setApproval(shotId, null);

  return { ok: true };
}

/** New shot order for a scene: renumbers n, keeps ids, takes and approvals (design 16-reorder). */
export function reorderShots(db: Db, sceneId: string, shotIds: string[]): Result {
  if (!db.getScene(sceneId)) return { ok: false, code: 404, message: 'Scene not found' };
  const current = db.listShots(sceneId).map((shot) => shot.id);

  const same =
    shotIds.length === current.length &&
    new Set(shotIds).size === shotIds.length &&
    shotIds.every((id) => current.includes(id));

  if (!same)
    return {
      ok: false,
      code: 400,
      message: 'The new order must list every shot of the scene once',
    };
  db.tx(() => shotIds.forEach((id, issue) => db.setShotNumber(id, issue + 1)));

  return { ok: true };
}

/** Anya's own name for the scene; an empty name brings back the one derived from the text. */
export function renameScene(db: Db, sceneId: string, title: string): Result {
  if (!db.getScene(sceneId)) return { ok: false, code: 404, message: 'Scene not found' };
  db.renameScene(sceneId, title || null);

  return { ok: true };
}
