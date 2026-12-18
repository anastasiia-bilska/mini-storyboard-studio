---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-027: Shot status and "Generate all" count only takes of the current version

Partially supersedes ADR-016 (the parts "status is the status of the latest take" and "Generate all takes shots without takes").

## Context and Problem Statement

Under ADR-016, a shot's status is the status of its latest take, and "Generate all" picks only shots without takes. Editing while takes are active is not allowed (ADR-003), so after an edit the latest take always belongs to the old version. Because of this, the row shows Done, "Generate all" skips the shot, and Approve is unavailable because the take is "Before edit". Anya sees "done" where there is no up-to-date take. An external code review found this.

## Decision Drivers

- The status in the row honestly matches the shot's current text.
- "Generate all" picks up shots that need a new take.
- Minimum changes: no new status, no changes to types or UI.

## Considered Options

1. **Status and "Generate all" based only on takes of the current version.** After an edit the shot becomes Not started.
2. **A new status `needs_take`.** It shows the shot already had takes, but it needs changes to types, UI, and E2E.
3. **Leave it as is** and describe the limitation in the README.

## Decision Outcome

**Chosen option: 1**, because it is one filter by version in two places, and Anya sees the real state of the shot.

- Status is the status of the latest take whose `shot_version` equals the shot's version, or Not started.
- "Generate all" queues shots that have no takes of the current version.
- Old takes stay in the history marked "Before edit" (ADR-016 unchanged).

## Consequences

- Good: after an edit, the row, the counters, and "Generate all" agree with what can be approved.
- Bad: an old take with status error is not counted as Failed after an edit. "Retry failed" (Tier 1) will not pick it up either, but the new text needs a new take, and "Generate all" will queue it.
- Revisit when: Anya needs to see in the row that the shot already had takes before the edit. Then option 2.

## More Information

- ADR-003, ADR-016.
