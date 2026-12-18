---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-016: The "shot → takes with a shot version" model, status from the latest take, approval only of the current version

Recorded 2026-12-17 from a decision made in the previous session, with refinements from this one.

Partially superseded by [ADR-027](027-status-from-current-version-takes.md): the status and "Generate all" count only takes of the current version.

## Context and Problem Statement

The assignment: statuses "waiting · generating · done · error"; "Generate again" adds a take, the old ones stay; a shot can be edited; pick the best take and approve it; at the top, progress "N of M approved". After an edit, the old images no longer match the shot text, and approving such an image would mislead Anya (the producer).

## Decision Drivers

- The card status is clear at a glance.
- Takes are never lost.
- An approval always matches the current shot text.

## Considered Options

1. **Status at the shot level, separate from takes** — drifts from what the takes actually are.
2. **Status is derived from the latest take; the take stores the shot version.**
3. **Option 2 + a prompt snapshot in each take** — deferred (ADR-006).

## Decision Outcome

**Chosen option: 2**, because the status is computed, not synchronized, and the take version directly says whether it is current.

- Status in the list: "Not started" (no takes) or the status of the latest take — `queued` / `generating` / `done` / `error`; there is no `cancelled`. Approval is shown separately.
- A take stores `shot_version`. "Before edit" is not a status but a computed label: take version ≠ shot version.
- "Generate new take" adds a take; finished old ones stay. "Generate all" queues only shots without takes — pressing it again does not duplicate. "Retry failed" — only shots whose latest take failed. Shots with unsaved drafts are skipped (ADR-004).
- Approval — only of a successful take of the current version; you can approve an older successful take of the current version if the new one failed. Approving another take replaces the previous approval; "Remove approval" removes it.
- Saving actual changes: shot version + 1, the approval is reset — one transaction; with no actual changes nothing changes. Editing is not allowed while takes are active (ADR-003).
- Progress at the top — the number of approved shots out of all.

## Consequences

- Good: no status drift; the take history is complete; an approval is always honest.
- Bad: an old take does not show which exact prompt it was made with (only the version number).
- Revisit when: real generation appears or comparing take prompts is needed — then a prompt snapshot in the take.

## More Information

- ADR-003, ADR-004, ADR-006, ADR-015.
