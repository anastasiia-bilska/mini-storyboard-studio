import type { Issue } from './rules';
import type { LlmShot } from './schema';
import type { DialogueCheck } from './types';

export type DialogueLine = { speaker: string; text: string };

// Only the `NAME: text` format is parsed; anything else is not dialogue (ADR-017).
// The name may be followed by a parenthetical: `MAYA (V.O.): …`.
// Written so that a name never ends in a space and spaces are never matched twice: linear time.
const NAME = String.raw`[A-Z][A-Z.'-]*(?: +[A-Z.'-]+)*`;
const PAREN = String.raw`[ \t]*(?:\([^)\n]*\)[ \t]*)?`;
const LINE = new RegExp(String.raw`^(${NAME})${PAREN}:\s([\s\S]*)$`);
// A paragraph ends at a blank line or where the next speaker line starts.
const PARAGRAPH_BREAK = new RegExp(String.raw`\n\s*\n|\n(?=${NAME}${PAREN}:\s)`);
// Headings, transitions and captions share the look of a speaker line but are not dialogue.
const NOT_A_SPEAKER =
  /^(?:INT|EXT)\b|\bTO$|^(?:FADE|DISSOLVE|SMASH|MATCH|JUMP|CUT|WIPE)\b|^(?:SUPER|LATER|MOMENTS LATER|CONTINUOUS|TITLE|CHYRON|NOTE|FLASHBACK|MONTAGE)$/;

const paragraphs = (sceneText: string) =>
  sceneText
    .split(PARAGRAPH_BREAK)
    .map((p) => p.trim())
    .filter(Boolean);

export function parseDialogue(sceneText: string): DialogueLine[] {
  return paragraphs(sceneText).flatMap((paragraph) => {
    const m = LINE.exec(paragraph);
    const speaker = m?.[1].trim();
    if (!m || !speaker || NOT_A_SPEAKER.test(speaker)) return [];
    return [{ speaker: speaker.toLowerCase(), text: m[2].split(/\s+/).join(' ') }];
  });
}

const STRICT_START = new RegExp(String.raw`^${NAME}${PAREN}:(?:\s|$)`);
const LOOSE_LABEL = /^([A-Z][a-zA-Z'-]*(?: [A-Z][a-zA-Z'-]*)?)[ \t]*(?:\([^)\n]*\)[ \t]*)?:/;

/**
 * A character speaks in a line that is not in the parsed format (`Maya: Hi.`, `CLAIRE:Sit.`).
 * Only a label that is a known character counts: `Time: 8pm` is just text.
 */
export const hasUnparsedCues = (sceneText: string, characterIds: string[]): boolean =>
  sceneText.split('\n').some((line) => {
    const l = line.trim();
    const label = LOOSE_LABEL.exec(l)?.[1].toLowerCase();
    return label !== undefined && characterIds.includes(label) && !STRICT_START.test(l);
  });

/** The first `NAME:` speaker who is not in the character list, or null (ADR-028). */
export const unknownSpeaker = (sceneText: string, characterIds: string[]): string | null =>
  parseDialogue(sceneText).find((l) => !characterIds.includes(l.speaker))?.speaker ?? null;

/**
 * The lines the verbatim check compares, and how the check ends up for this scene.
 * The check is skipped, never blocking, when a speaker is not a character (ADR-028) or a
 * character speaks in a format the parser cannot read (ADR-017).
 */
export function sceneDialogue(
  sceneText: string,
  characterIds: string[],
): { lines: DialogueLine[]; check: DialogueCheck } {
  if (unknownSpeaker(sceneText, characterIds)) return { lines: [], check: 'unknown_speaker' };
  if (hasUnparsedCues(sceneText, characterIds)) return { lines: [], check: 'unreadable' };
  const lines = parseDialogue(sceneText);
  return { lines, check: lines.length ? 'ok' : 'skipped' };
}

// Lower case, one kind of apostrophe, no brackets or punctuation except an apostrophe inside a word.
const WORD = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;
const pairs = (lines: DialogueLine[]) =>
  lines.flatMap(({ speaker, text }) =>
    (
      text
        .replace(/\([^)]*\)/g, ' ')
        .toLowerCase()
        .replace(/[’‘`]/g, "'")
        .match(WORD) ?? []
    ).map((word) => ({ speaker, word })),
  );

const CONTEXT_WORDS = 5;

/** The first place where the shots' lines, in order, stop matching the scene's lines. */
export function compareDialogue(expected: DialogueLine[], shots: LlmShot[]): Issue | null {
  const want = pairs(expected);
  const got = pairs(shots.flatMap((s) => (s.line ? [s.line] : [])));
  const i = want.findIndex((w, k) => w.speaker !== got[k]?.speaker || w.word !== got[k]?.word);
  const at = i === -1 ? (got.length > want.length ? want.length : -1) : i;
  if (at === -1) return null;
  const quote = (p: typeof want) =>
    p
      .slice(at, at + CONTEXT_WORDS)
      .map((x) => x.word)
      .join(' ') || '(nothing)';
  const speaker = (want[at] ?? got[at]).speaker;
  return {
    shot: null,
    field: 'line.text',
    message: `Dialogue differs from the scene starting at word ${at + 1} (${speaker}): expected "${quote(want)}", got "${quote(got)}"`,
  };
}
