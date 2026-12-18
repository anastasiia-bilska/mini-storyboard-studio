import {
  LlmResponseSchema,
  compareDialogue,
  sceneDialogue,
  type DialogueCheck,
  type DialogueLine,
  MAX_SPLIT_ATTEMPTS,
  VALIDATION_FAILED,
  validateShots,
  type Attempt,
  type Character,
  type LlmShot,
} from '@studio/shared';
import { LlmCallError, type LlmClient, type LlmMessage } from './llm/gemini';
import { buildCorrectionPrompt, buildScenePrompt, buildSystemPrompt } from './llm/prompt';

type SplitResult =
  | { ok: true; shots: LlmShot[]; attempts: Attempt[]; dialogueCheck: DialogueCheck }
  | { ok: false; attempts: Attempt[]; failure: string };

/** `shots.0.duration` → `Shot 1: duration`: the model sees shots numbered from 1. */
function issuePath(path: PropertyKey[]): string {
  const [root, index, ...rest] = path;

  if (root === 'shots' && typeof index === 'number')
    return [`Shot ${index + 1}`, rest.join('.')].filter(Boolean).join(': ');

  return path.join('.') || 'response';
}

/** Parse → schema → rules → dialogue. Returns the shots or the errors to send back to the model. */
function validateReply(
  text: string,
  characterIds: string[],
  dialogue: DialogueLine[],
): { shots: LlmShot[] } | { errors: string[] } {
  let json: unknown;

  try {
    json = JSON.parse(text);
  } catch {
    return { errors: ['Response is not valid JSON'] };
  }

  const parsed = LlmResponseSchema.safeParse(json);

  if (!parsed.success) {
    return {
      errors: parsed.error.issues.map((issue) => `${issuePath(issue.path)}: ${issue.message}`),
    };
  }

  const issues = validateShots(parsed.data.shots, characterIds);

  if (issues.length)
    return { errors: issues.map((issue) => `Shot ${issue.shot}: ${issue.message}`) };
  // No lines: the scene has none, or the check is skipped for it (ADR-017, ADR-028).
  const diff = dialogue.length ? compareDialogue(dialogue, parsed.data.shots) : null;

  if (diff) return { errors: [diff.message] };

  return { shots: parsed.data.shots };
}

export async function splitScene(
  deps: { llm: LlmClient; now: () => number },
  input: { sceneText: string; characters: Character[] },
  onAttempt: (attempts: Attempt[], current: number) => void,
): Promise<SplitResult> {
  const system = buildSystemPrompt(input.characters);
  const characterIds = input.characters.map((character) => character.id);
  const { lines: dialogue, check: dialogueCheck } = sceneDialogue(input.sceneText, characterIds);
  const messages: LlmMessage[] = [{ role: 'user', text: buildScenePrompt(input.sceneText) }];
  const attempts: Attempt[] = [];

  for (let attemptNumber = 1; attemptNumber <= MAX_SPLIT_ATTEMPTS; attemptNumber++) {
    onAttempt(attempts, attemptNumber);
    const started = deps.now();
    let reply;

    try {
      reply = await deps.llm(system, messages);
    } catch (err) {
      if (!(err instanceof LlmCallError)) throw err;

      attempts.push({
        n: attemptNumber,
        errors: [err.message],
        tokens: null,
        ms: deps.now() - started,
      });

      return { ok: false, attempts, failure: `LLM call failed: ${err.message}` };
    }

    const result = validateReply(reply.text, characterIds, dialogue);
    const errors = 'errors' in result ? result.errors : [];

    attempts.push({ n: attemptNumber, errors, tokens: reply.tokens, ms: deps.now() - started });
    if ('shots' in result) return { ok: true, shots: result.shots, attempts, dialogueCheck };

    messages.push(
      { role: 'model', text: reply.text },
      { role: 'user', text: buildCorrectionPrompt(errors) },
    );
  }

  return { ok: false, attempts, failure: VALIDATION_FAILED };
}
