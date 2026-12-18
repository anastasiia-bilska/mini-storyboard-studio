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
};

export type Attempt = { n: number; errors: string[]; tokens: number | null; ms: number };

export type SplitRecord = {
  status: 'running' | 'done' | 'failed';
  attempts: Attempt[];
  failure: string | null;
  currentAttempt: number;
  dialogueCheck?: 'ok' | 'skipped'; // level 1 (ADR-017)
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
