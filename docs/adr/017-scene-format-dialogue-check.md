---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-017: Verbatim dialogue check only for the `NAME: text` format

Refines ADR-006 (the verbatim dialogue rule).

Partially superseded by [ADR-028](028-unknown-speaker-warning.md): an unknown speaker is a warning that skips the check, not a 400 error.

## Context and Problem Statement

ADR-006 requires that the lines from the LLM, joined in shot order, match the lines of the scene. For that, a parser has to find the lines in the scene text. The example from the assignment is written in the `CLAIRE: text` format. The classic screenplay format (Final Draft, WriterDuet, Celtx, Fountain markup) is different: the name on its own line, stage directions in parentheses, `(V.O.)`, `(O.S.)`, `(CONT'D)`, transitions like `CUT TO:`, dual-column dialogue, page breaks with `(MORE)`. After pasting from a PDF, indentation is lost, and an all-caps line can be a name, a scene heading, a transition, or a marker like `LATER`.

## Decision Drivers

- Full coverage of the format from the assignment.
- An unexpected format does not block work.
- The error is clear both to the model (so it can correct) and to Anya (the producer).
- A punctuation mismatch at the point where a line is split does not fail the check.

## Considered Options

1. **Only the `NAME: text` format**; other formats skip the verbatim check, with a note.
2. **Option 1 + the classic format** — +30–45 min, many edge cases that are not in the assignment.
3. **The LLM extracts the lines itself** — checking the model against its own response.
4. **(Considered 2026-12-18 after review.) A dialogue mismatch on the last attempt is a warning, not a failure:** accept shots with `dialogueCheck: 'mismatch'` if there are no other errors. This saves a scene where the parser joined a stage direction to a line, but weakens the mandatory rule of ADR-006: a shortened or reordered line would be accepted too.

## Decision Outcome

**Chosen option: 1**, because it fully covers the assignment's input, and on other formats it honestly skips the check instead of producing false errors.

- Parser: paragraphs are separated by blank lines; a line is a paragraph that matches `^([A-Z][A-Z .'-]*):\s`; line breaks inside a paragraph are joined; the name is lowercased. Paragraphs without a colon (`LATER.`, `A WAITER sets down…`) are not lines.
- Normalization: lowercase; uniform quotes and apostrophes; no punctuation except an apostrophe inside a word; whitespace collapsed.
- Sequences of `(speaker, word)` pairs are compared — this catches shortening, reordering, and words given to another character.
- The error is the first mismatch: "Dialogue differs from the scene starting at word N (speaker): expected "…", got "…"".
- No lines in the `NAME:` format found → the split runs without the verbatim check; Anya sees the note "No `NAME: line` dialogue found — dialogue check skipped".
- ~~A speaker not in the character list — a clear error before the LLM call.~~ Superseded by ADR-028: the split runs without the verbatim check, with a note saying who was not found.
- Anya's manual edits are not checked for verbatim dialogue.
- Option 4 is rejected: verbatim dialogue stays mandatory, and a mismatch after three attempts fails the split. The cost of the parser is described in the consequences and in the README.

## Consequences

- Good: ~20 min with unit tests; the assignment's format is fully covered; the error is usable by the model for a correction.
- Bad: for the classic format — the most likely one in real screenplays — there is no verbatim check.
- Bad: a stage direction on the next line after a line of dialogue with no blank line between them (`MAYA: Then tell me.` + `She walks away.`) is joined to the line. A correct model response then fails the check, and all three paid attempts can be spent on it. The scene from the assignment has blank lines, so it is not affected; the README asks for a blank line after each line of dialogue.
- Revisit when: Anya pastes screenplays from screenwriting software — then a classic-format parser (Fountain) or import of `.fdx` / `.fountain` files. Or when scenes in real work often fail because of a joined stage direction — then option 4 or smarter paragraph splitting.

## More Information

- ADR-006, ADR-014; `docs/backlog-additions.md`.
