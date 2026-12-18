---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-019: A split attempt summary with tokens — on both success and failure

Partially supersedes ADR-007 (the part "attempt history and tokens are deferred").

## Context and Problem Statement

ADR-007 stored only the counter and the errors of the last attempt, and only on failure; it deferred the attempt history and tokens. The contact from the company clarified: the three-call limit is needed because "in the future it saves tokens", and "if it did not work the first time, you can write which attempt worked and what the problem was". So they care about seeing both a successful split that was not first-try and the token spend. Gemini returns the token count in every response, so there is enough data.

## Decision Drivers

- Fulfill the contact's explicit request.
- Show the token spend — the very argument for the limit.
- Minimum code: no separate table and no separate screen.

## Considered Options

1. **Keep ADR-007** — nothing is visible on success.
2. **An array of attempts in the split record + a compact summary in the UI.**
3. **A separate attempts table and a history viewer** — ~45+ min.

## Decision Outcome

**Chosen option: 2**, because it fulfills the contact's request in ~20 min and adds no tables.

- The split record has a JSON field `attempts: [{ n, errors[], tokens, ms }]`; `tokens` comes from the provider response metadata; a call failure (network, timeout) is recorded as an attempt with its own reason, but does not count as a correction attempt (ADR-014).
- UI after success: a row "Split on attempt N of 3 · K issues fixed · T tokens" that expands into the errors of each previous attempt; on first-try success — "Split on attempt 1 of 3 · T tokens".
- UI after failure: the errors of all three attempts, the last one expanded; plus the scene text and "Try again" (ADR-007).
- `npm run smoke:llm` writes the same fields (ADR-018).

## Consequences

- Good: you can see which attempt worked, what was corrected, and how many tokens it cost — this directly answers the reviewer's question "what does Anya see when the LLM makes a mistake".
- Bad: ~20 min over the plan; a JSON field is not suitable for aggregated analytics across many scenes.
- Revisit when: analytics on prompt quality or cost across many scenes is needed — then a separate attempts table (backlog "Scale": error metrics per rule, cost per scene).

## More Information

- ADR-007, ADR-014, ADR-018; the contact's answers are in the working notes (not in the repo).
