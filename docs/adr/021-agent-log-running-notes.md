---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-021: Keep AGENT_LOG as running notes during the work, with reminders from the assistant

## Context and Problem Statement

The assignment requires an honest AGENT_LOG: 2–3 key prompts and 2 mistakes by the assistant. If it is written at the end from memory, the specifics get lost, the examples look made up, and the log itself eats the time reserve for docs (ADR-020). The material is appearing already: the session grilling the decisions before code is a key prompt, and it had real mistakes by the assistant.

## Decision Drivers

- Real examples with details instead of ones reconstructed from memory.
- Do not spend the docs reserve on reconstructing history.
- The author writes the AGENT_LOG text; the assistant only reminds what is worth recording.

## Considered Options

1. **Write it at the end.** Zero effort along the way, but the examples are vague, and it uses up the docs reserve.
2. **Running notes.** 1–2 lines per event in `AGENT_LOG.md`, ~15 min at the end to tidy up.

## Decision Outcome

**Chosen option: 2.** This keeps the log honest and specific, and it costs almost nothing at the end.

- `AGENT_LOG.md` is created at the start of implementation. The first entries come from the decision-grilling session (working notes (not in the repo)):
  - the assistant considered `shot_type` / `setting` useless;
  - the assistant suggested tests without E2E;
  - the assistant suggested asking the contact, although they had already been asked.
- Each entry is 1–2 lines: the prompt or situation, what the assistant did wrong, how it was corrected.
- Every time the author corrects the assistant or rejects its suggestion, the assistant reminds her to add an entry. The assistant does not write the entry text.
- At the end (within the docs reserve), the entries are tidied up and selected: 2–3 prompts, 2 mistakes.

## Consequences

- Good: the log is based on real episodes. At the end it takes ~15 min instead of ~30–40.
- Bad: it needs discipline. The reminders interrupt the work a little.
- Revisit when: there are too many entries to select from — then record only mistakes that changed a decision or the code.

## More Information

- ADR-020; working notes (not in the repo) (the section about mistakes and corrections).
