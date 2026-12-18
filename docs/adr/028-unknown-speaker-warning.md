---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-028: An unknown speaker is a warning that skips the verbatim check, not a 400

Partially supersedes ADR-017 (the part "a speaker who is not in the character list is a clear error before the LLM call").

## Context and Problem Statement

Under ADR-017, a line `NAME: text` where `NAME` is not a character from the base returned 400 before the LLM call. The parser cannot tell a name from a heading or a transition with a colon, so such lines were filtered out by a list of exceptions (`INT`, `CUT TO`, `FADE IN`, `MOMENTS LATER`, and so on). A code review showed the list is incomplete: `LATER THAT NIGHT:`, `THE NEXT MORNING:`, `INTERCUT:`, `ANGLE ON:`, `CLOSE ON:`, `INSERT:`, `TIME CUT:` with text after the colon blocked the whole scene. Anya could not split the scene even though it was valid. This contradicts the ADR-017 driver "an unexpected format does not block the work".

## Decision Drivers

- A valid scene is never blocked by a parser heuristic.
- Anya understands why the verbatim check was not run.
- Minimum code, no new DB fields.

## Considered Options

1. **Keep the 400 and extend the exception list.** A real unknown speaker is caught before LLM quota is spent, but the list will never be complete, and every missed label blocks the scene again.
2. **A warning instead of a 400.** The split goes ahead; the verbatim check for the scene is skipped, and we show who was not found among the characters.

## Decision Outcome

**Chosen option: 2**, because a false alarm costs Anya stopped work, while a skipped check costs only a note.

- `POST /api/scenes` no longer checks speakers: a scene with an unknown `NAME:` is accepted (202).
- If any `NAME:` speaker is not from the base, the verbatim check is skipped for the whole scene: `dialogueCheck: 'unknown_speaker'`. Otherwise the check would compare lines that the model cannot assign to a non-character, and would waste correction attempts.
- After the split, Anya sees `<NAME> is not in the character list — dialogue check skipped`. The name is not stored separately: the scene text and the character list do not change, so the client finds it with the same `unknownSpeaker` function from `shared`.
- The exception list for headings and transitions stays: it prevents skipping the check where the label is surely not a speaker.
- Order of skip reasons: first an unknown speaker, then a character's line in an unrecognized format (ADR-017).

## Consequences

- Good: a scene with any colon label gets split; the reason for the skip is named.
- Bad: a real unknown speaker (`WAITER: Wine?`) no longer stops the split before the LLM call. The model cannot assign a line to a non-character (`line.speaker` must be from the base), so the waiter's line ends up in the action or gets lost, and the check will not notice. Anya finds out only after the split, when the LLM quota is already spent.
- Revisit when: the character list becomes editable. Then the warning can offer "add character" and split the scene again.

## More Information

- ADR-006, ADR-017.
