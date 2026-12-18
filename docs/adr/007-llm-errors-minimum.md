---
status: Accepted; partially superseded by ADR-019 (attempt history and tokens)
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-007: Minimal LLM error handling — no auto-retries and no attempt history

## Context and Problem Statement

The assignment: if the response is still bad after two corrections — "show Anya what exactly is wrong"; it grades whether retries are bounded and what Anya sees when the LLM fails; Step 5 — "error: what happened and what to click next"; nothing is lost after a reload. Earlier we planned an attempt history with tokens and a viewer, different messages for network / 429 / key, and automatic network retries. Together that is ~1+ h on an already full budget.

## Decision Drivers

- Meet every point of the assignment on LLM errors.
- Nothing is lost after a reload (including the failed split card).
- Anya controls retries — no complex policy.

## Considered Options

1. **Full version** — an attempts table, a history viewer with time and tokens, three types of provider errors, auto-retries with backoff.
2. **Minimum** — an attempt counter and the last attempt's errors in the split record; one generic message for a call failure; a separate one for a missing key.
3. **Nothing beyond "failed"** — breaks "show what exactly is wrong".

## Decision Outcome

**Chosen option: 2**, because it covers every point of the assignment in ~20–30 min, and the rest won't need a rewrite if added later.

- The split record stores the status, the attempt counter, and the errors of the last attempt; there is no separate attempts table.
- UI: "AI is correcting the response · attempt N of 3" during the loop; "Validation failed · attempt 3 of 3" + a list of errors per shot; invalid shots don't reach the board.
- Any LLM call failure (network, 429, timeout, provider response) — one message with the cause as is and a "Try again" button; no auto-retries.
- Missing key — a separate explanation, before the call, of what to put in `.env`; the app starts and saved data is available. Secrets are never shown.
- The scene text stays (ADR-004).

## Consequences

- Good: little code; no retry policy to test; Anya always sees the cause and the next action.
- Bad: the 429 message is less friendly than it could be; the history of previous attempts and token usage is not visible; a temporary network failure needs a manual click.
- Revisit when: time is left (in this order: different messages for network / 429 / key → attempt history → auto-retries with backoff), or the share of temporary failures is noticeable in real runs.

## More Information

- `docs/backlog-additions.md` — "If time allows".
- Mockups 02, 03, 12, 13 (`docs/design-review.md`).
