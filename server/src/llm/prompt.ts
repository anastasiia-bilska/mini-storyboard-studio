import { createHash } from 'node:crypto';
import { CHARACTERS, type Character } from '@studio/shared';
import { RESPONSE_SCHEMA } from './gemini';

export function buildSystemPrompt(characters: Character[]): string {
  return `You split a TV series scene into shots for AI image generation.

Return JSON: {"shots": [...]}, shots in story order, numbered n = 1, 2, 3…
Each shot: n, duration (seconds), characters (ids), extras, action, line, and optionally title, shot_type, setting.

Rules — every answer is checked by code:
- duration is between 2 and 6 seconds.
- characters contains only ids from the character list below.
- Background people without an id (a waiter, passers-by) go to "extras", never to "characters".
- line is {"speaker": <character id>, "text": ...} or null. The speaker must be in that shot's characters.
- A line has at most floor(duration × 2.5) words (words are split by spaces; a dash or other punctuation standing alone is not a word): 2 s → 5, 4 s → 10, 6 s → 15.
- Keep every line of dialogue word for word. Never shorten or paraphrase a line: split a long line across consecutive shots of the same speaker instead.
- action describes what we see in the shot, in one or two sentences.
- title (optional): 2–4 words naming the shot.
- shot_type (optional): one of wide, medium, close_up, insert.
- setting (optional): place and time of day. Update it after a time jump such as LATER.

Characters (JSON):
${JSON.stringify(characters, null, 2)}`;
}

export const buildScenePrompt = (sceneText: string) => `Scene:\n\n${sceneText}`;

export const buildCorrectionPrompt = (errors: string[]) =>
  `Your answer failed the checks:\n${errors.map((error) => `- ${error}`).join('\n')}\n\nFix these problems and return the full corrected list of shots.`;

/**
 * Short hash of the prompt templates and the response schema the model gets, stored with every split so stats and evals can compare
 * prompt changes (ADR-033). Rendered with the seeded characters: a different character list is
 * data, not a new prompt.
 */
export const PROMPT_VERSION = createHash('sha256')
  .update(buildSystemPrompt(CHARACTERS))
  .update(buildScenePrompt(''))
  .update(buildCorrectionPrompt(['']))
  .update(JSON.stringify(RESPONSE_SCHEMA))
  .digest('hex')
  .slice(0, 8);
