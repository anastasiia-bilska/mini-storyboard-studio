import type { LlmShot } from './schema';

export type TakeStatus = 'queued' | 'generating' | 'done' | 'error';
export type ShotStatus = 'not_started' | TakeStatus;

export type Take = {
  id: string;
  shotId: string;
  shotVersion: number;
  status: TakeStatus;
  imageUrl: string | null;
  error: string | null;
  queuedAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  // The shot's text this take was made from; null for takes made before it was kept.
  shotText: { action: string; line: LlmShot['line'] } | null;
};

// ok: checked; skipped: no `NAME:` dialogue in the scene; unreadable: a character speaks in another
// format; unknown_speaker: a `NAME:` speaker is not in the character list (ADR-028).
export type DialogueCheck = 'ok' | 'skipped' | 'unreadable' | 'unknown_speaker';

export type Attempt = { n: number; errors: string[]; tokens: number | null; ms: number };

export type SplitRecord = {
  status: 'running' | 'done' | 'failed';
  attempts: Attempt[];
  failure: string | null;
  currentAttempt: number;
  dialogueCheck?: DialogueCheck; // level 1 (ADR-017)
};

export type Shot = Omit<LlmShot, 'title' | 'shot_type' | 'setting'> & {
  id: string;
  sceneId: string;
  version: number;
  approvedTakeId: string | null;
  title: string | null;
  shotType: string | null;
  setting: string | null;
};

export type ShotView = Shot & { status: ShotStatus; takes: (Take & { beforeEdit: boolean })[] };

export type BoardSnapshot = {
  llmConfigured: boolean;
  scenes: { id: string; title: string; shots: number; approved: number }[];
  scene: { id: string; text: string; split: SplitRecord } | null;
  shots: ShotView[];
  progress: { approved: number; total: number };
  counts: { queued: number; generating: number; failed: number };
};
