---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-015: A three-slot FIFO pool in the server process with queue recovery from the DB

Recorded 2026-12-17 from a decision made in the previous session.

## Context and Problem Statement

The assignment: fake generation 5–20 s, ~20% errors, success is a 360×640 placeholder URL; no more than three at once, the rest wait in a queue, failed ones do not break others; "after starting 9 shots, 3 run at once". Nothing is lost after a reload — including the queue after a server restart.

## Decision Drivers

- The limit of three concurrent generations always holds.
- An error in one job is isolated.
- The queue and results survive a restart.
- Deterministic tests (ADR-005).

## Considered Options

1. **In-memory pool with no persistence** — the queue is lost on restart.
2. **In-memory pool, the state of each take in SQLite, recovery on startup.**
3. **A separate queue (BullMQ + Redis, pg-boss)** — extra infrastructure for a local assignment.

## Decision Outcome

**Chosen option: 2**, because SQLite is the source of truth and the pool is only an executor; no extra infrastructure.

- FIFO: the next job starts as soon as a slot frees up; queue order is by the time a job was queued.
- Each take in the DB: `queued` → `generating` → `done` / `error`; each status change is a separate write.
- The simulator is a function with `random` and `sleep` dependencies; URL `https://picsum.photos/seed/<id>/360/640`; an error is a `throw` that the pool catches and writes to the take.
- After a restart: `queued` takes go back into the pool in queue order; `generating` → `error` "interrupted by restart"; an unfinished split → `failed`; finished takes and the approval are kept.
- There is no take cancellation (ADR-003).
- One queue for all scenes (ADR-010).

## Consequences

- Good: the limit and isolation in one place; a restart does not lose the queue; easy to test.
- Bad: one process — the pool does not scale to several servers; three slots is a constant of the assignment, not proof of capacity.
- Revisit when: there are several server instances or real provider quotas — then a reliable queue with a global limit (backlog "Scale").

## More Information

- ADR-003, ADR-010, ADR-011, `docs/backlog-additions.md` — "Scale".
