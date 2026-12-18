---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-006: The LLM shot contract — required rules from the assignment, optional fields for generation, and an in-order dialogue check

## Context and Problem Statement

The assignment gives an example shot (`n`, `duration`, `characters`, `action`, `line`) and validation rules, and for everything else says "What other fields to add is your call". For real image generation, the shot type and the place/time matter: in the example, after LATER it is the same place, but at night and with the restaurant empty. At the same time, every extra required field is one more reason to burn a correction attempt (three calls in total). The main trap in the example is Claire's ~46-word line: the LLM may cut it down to 15 words, and the four rules of the assignment would not notice.

## Decision Drivers

- The four rules of the assignment — no slack.
- Extra fields are useful for generation but don't waste correction attempts.
- The scene's dialogue is not lost or distorted.
- Minimal code within 6–8 hours.

## Considered Options

1. **Only the fields from the assignment's example** — simplest, but leaves "your call" unanswered, and the image prompt has no shot type or time of day.
2. **Extra fields are required** — an error in any of them triggers an LLM retry.
3. **Extra fields are optional and don't trigger a retry** + a verbatim dialogue check + image prompt assembly.
4. Option 3 **+ a prompt snapshot in every take** — +20–30 min; the version number is enough for the "before edit" mark.

## Decision Outcome

**Chosen option: 3**, because it answers "your call" with the fields generation needs, without spending correction attempts, and comparing the dialogue in order catches a long line being cut.

Required rules (error → LLM retry): JSON shape (Zod), `duration` 2–6, `characters` only with IDs from the database, words in the line ≤ `duration × 2.5` (words are split on spaces, weren't is one word), `line.speaker` is an ID from the database that is present in the same shot's `characters`, verbatim dialogue: all `line.text` values are joined in shot order and compared with the scene's joined lines after normalization (in order — so reordered lines are caught too). Lines are not shortened but split across shots; the prompt states the word budget.

Optional fields (an invalid value is dropped, no retry):
- `title` — 2–4 words for the list; if missing — the first words of `action`; not editable;
- `shot_type` — `wide` / `medium` / `close_up` / `insert`;
- `setting` — place and time of day; the prompt says to update it after LATER;
- `extras` — background people in the frame (a waiter), default `[]`, so they don't end up in `characters`;
- `line` may be `null`.

The image prompt is built by a pure function in `shared` from the shot type, place, action, and the characters' appearance and clothing from the database (the jacket goes in `action`); the simulator ignores it; a collapsed block on the card shows the prompt for the current shot version. No prompt snapshot is stored in takes. Anya's manual edits are not checked against the original dialogue verbatim (only the duration and word rules from the shared validators).

## Consequences

- Good: the chain "scene → structured fields → image prompt" is visible; cutting a long line doesn't pass; junk in optional fields costs no attempts.
- Bad: the line parser (`^([A-Z]+):` per paragraph) does not fit every script format; an old take doesn't show which prompt it was made with.
- Revisit when: real generation arrives (then a prompt snapshot in the take and `shot_type` validated as required), other script formats appear, or metrics show the verbatim check often fails all three attempts.

## More Information

- working notes (not in the repository) — open question 5 (scene format).
