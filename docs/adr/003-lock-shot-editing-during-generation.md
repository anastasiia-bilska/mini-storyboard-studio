---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-003: Lock shot editing while the shot has an active take

## Context and Problem Statement

The assignment requires the ability to "edit a shot (action, line) before generation". Earlier we agreed on more: editing during generation, with canceling unfinished takes, freeing the slot, and guarding against a late result. That decision itself raised open questions: the race "saving an edit vs generation finishing", the meaning of a `cancelled` status for the card and for bulk retry, a cancel warning before saving. The budget is 6–8 hours.

## Decision Drivers

- Meet the assignment without extra complexity.
- No races between an edit and a generation result.
- Anya must be able to keep working while something is generating.
- Don't spend slots (and, in a real system, money) on generating a stale version.

## Considered Options

1. **Editing during generation with cancellation (previous decision)** — saving cancels this shot's `queued`/`generating` takes; needs a `cancelled` status, ignoring late results, and a warning before saving.
2. **Lock editing** — while the shot has a `queued` or `generating` take, the fields are read-only with a hint; the server responds 409 to a change to such a shot.
3. **Editing without cancellation** — active takes run to the end and immediately become "before edit"; no lock and no `cancelled`, but slots are spent on a stale version, and for a while the card shows "generating" for something no longer needed.

## Decision Outcome

**Chosen option: 2**, because it removes cancellation, the `cancelled` status, and the "save vs done" race completely, and the cost — waiting on one shot (up to ~20 s, up to a minute in the queue) — does not get in the way of working with other shots.

Details:
- The check runs on the server, in the same transaction as the shot change; the UI lock is only a hint, not protection.
- After saving actual changes: shot version +1, finished takes become "before edit", approval is reset — one transaction.
- After a restart, `generating` → error "interrupted by restart", so the lock never hangs forever; a `queued` take keeps holding the lock after a restart until it runs.

## Consequences

- Good: fewer states (only the four statuses from the assignment); no cancellation logic in the pool; no races; simpler tests (no "cancel while running" scenarios).
- Bad: Anya can't fix a shot the moment she spots a mistake if it is already in the queue — she has to wait; there is no "cancel" button for the queue.
- New conflict (open question): an unsaved draft + starting generation of this shot would make the form read-only with unsaved text. Needs a rule for "Generate" on the card and for "Generate all".
- Revisit when: users complain about waiting, the queue gets long (real generation, minutes of waiting), or generation costs money and canceling queued takes is needed — then add "cancel queued takes" (only `queued`, without interrupting `generating`).

## More Information

- ADR-002 (polling instead of SSE).
