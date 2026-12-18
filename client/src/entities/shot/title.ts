import type { ShotView } from '@studio/shared';

const TITLE_WORDS = 4;

/** The model's title, else the first words of the action (ADR-006). */
export const shotTitle = (shot: ShotView): string =>
  shot.title?.trim() || shot.action.split(/\s+/).slice(0, TITLE_WORDS).join(' ');
