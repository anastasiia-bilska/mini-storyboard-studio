---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-014: A "1 + 2" correction loop with the full list in the conversation continuation

Recorded 2026-12-17 from a decision made in the previous session.

## Context and Problem Statement

The assignment: code checks the LLM response; if something is wrong, the errors are sent back to the LLM, "2 attempts at most"; if it is still bad after that, show Anya (the producer) what exactly is wrong. The stakeholder clarified: the initial call + at most two corrections, three calls in total. Reviewers check "whether retries are limited".

## Decision Drivers

- Exactly three calls at most.
- The model sees its previous response and the specific errors.
- Only fully valid shots reach the board.

## Considered Options

1. **A new request from scratch** with the list of errors — the model does not see its own response.
2. **Conversation continuation: the model returns the full corrected list.**
3. **Conversation continuation: the model returns only the corrected shots** — complex merging and numbering.

## Decision Outcome

**Chosen option: 2**, because the model sees its own response and the errors, and the full list removes merging.

- After each response the server checks the Zod schema and the business rules (ADR-006); errors are worded specifically (shot number, field, actual and allowed value) and added to the conversation.
- At most three calls per split; network failures do not count as correction attempts and are not retried automatically (ADR-007).
- Invalid shots do not reach the board; after the third failure — a card with the errors of the last attempt, the scene text, and "Try again".
- A speaker not in the character list — a clear error before the LLM call.

## Consequences

- Good: a clear cost limit; the model corrects rather than generates again; simple logic.
- Bad: the conversation continuation grows the input tokens with each attempt; with the full list, the model can break shots that were already correct.
- Revisit when: the share of failures after three attempts is noticeable — then improve the prompt and the error messages, not add attempts.

## More Information

- ADR-006 (shot contract), ADR-007 (errors), ADR-013 (provider).
