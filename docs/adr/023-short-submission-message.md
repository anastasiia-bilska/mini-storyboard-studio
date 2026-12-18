---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-023: A short message to the contact at submission, details in the README

The `smoke:llm` result below now comes from `npm run eval:llm` ([ADR-033](033-llm-split-stats-and-eval.md)).

## Context and Problem Statement

There are no new questions for the contact (working notes (not in the repository), "Contact's answers"), so at submission we send a single message. The contact asked to show "which attempt it worked on and what the problem was". The risk of a long message: it duplicates the README, drifts from it, and reads worse in a messenger.

## Decision Drivers

- In half a minute the reviewer understands what to look at and what was left out on purpose.
- One source of truth: the README.
- Answer the contact's request about attempts.

## Considered Options

1. **A short message, the rest in the README.**
2. **A detailed message with architecture and decisions.** Duplicates the README.
3. **Only a link to the repository.** The reviewer does not know what to pay attention to.

## Decision Outcome

**Chosen option: 1.**

The message contains:

- links to the repository and the Loom (ADR-022);
- one command to run it;
- 2–3 lines on "what was left out on purpose" with a link to the README section;
- the result of `npm run smoke:llm` in one line (how many succeeded and on which attempts, ADR-019);
- the time spent.

How we work:

- We write the message as the last step, after the Loom, because the `smoke:llm` result and the time are only known then.
- The assistant prepares a draft; the author sends it.

## Consequences

- Good: short, no drift from the README; the contact's request about attempts is covered.
- Bad: the reviewer looks for details in the README.
- Revisit when: the contact asks for a different submission format.

## More Information

- ADR-019, ADR-020, ADR-022; working notes (not in the repository).
