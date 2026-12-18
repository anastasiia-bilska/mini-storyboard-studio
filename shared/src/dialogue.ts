import type { Issue } from './rules';
import type { LlmShot } from './schema';

export type DialogueLine = { speaker: string; text: string };

// Only the `NAME: text` format is parsed; anything else is not dialogue (ADR-017).
const LINE = /^([A-Z][A-Z .'-]*):\s([\s\S]*)$/;

export function parseDialogue(sceneText: string): DialogueLine[] {
  return sceneText.split(/\n\s*\n/).flatMap((paragraph) => {
    const m = LINE.exec(paragraph.trim());
    if (!m) return [];
    return [{ speaker: m[1].trim().toLowerCase(), text: m[2].split(/\s+/).join(' ') }];
  });
}

// Lower case, one kind of apostrophe, no punctuation except an apostrophe inside a word.
const WORD = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;
const pairs = (lines: DialogueLine[]) =>
  lines.flatMap(({ speaker, text }) =>
    (text.toLowerCase().replace(/[’‘`]/g, "'").match(WORD) ?? []).map((word) => ({
      speaker,
      word,
    })),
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
