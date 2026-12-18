import type { ShotView } from '@studio/shared';

export type TestTake = ShotView['takes'][number];

export const makeTake = (over: Partial<TestTake> = {}): TestTake => ({
  id: 't1',
  shotId: 's1',
  shotVersion: 1,
  status: 'done',
  imageUrl: 'https://img.test/t1.png',
  error: null,
  queuedAt: 0,
  shotText: null,
  startedAt: 0,
  finishedAt: 1,
  beforeEdit: false,
  ...over,
});

export const makeShot = (over: Partial<ShotView> = {}): ShotView => ({
  id: 's1',
  sceneId: 'sc1',
  n: 1,
  duration: 4,
  characters: ['claire'],
  extras: [],
  action: 'Claire sits down, out of breath',
  line: { speaker: 'claire', text: "You weren't supposed to find out." },
  version: 1,
  approvedTakeId: null,
  title: null,
  shotType: null,
  setting: null,
  status: 'not_started',
  takes: [],
  ...over,
});
