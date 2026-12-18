---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-002: Update the board by polling, not SSE

## Context and Problem Statement

The board must show generation progress (each takes 5–20 s, up to three at once, the rest wait in the queue) and the result of a scene split, and show the same state after a page reload. Earlier we agreed on SSE for events plus HTTP for the initial state and commands. SSE needs reconnect logic, reconciling the initial snapshot with the event stream (missed or stale events), streaming setup through the Vite proxy, and a separate test with a real HTTP connection. The assignment's budget is 6–8 hours, there is a single user, and it runs locally.

## Decision Drivers

- Time budget: every hour spent on transport is an hour taken from UX and LLM validation, which are what gets graded.
- Correctness after a reload, a lost connection, and a server restart: one source of truth, the server snapshot.
- Easy testing: no long-lived connections in tests.
- The update delay must be unnoticeable compared to generation time (5–20 s).

## Considered Options

1. **SSE (previous decision)** — the server sends change events; on reconnect the client loads a snapshot and applies new events.
2. **Polling** — every 1–2 s the client requests `GET /board` and gets a full snapshot; after each command, an extra request right away.
3. **WebSocket** — a two-way channel; two-way is not needed here, and reconnect complexity is the same as with SSE.

## Decision Outcome

**Chosen option: 2**, because every response is a full snapshot: no event ordering, no missed events, and no separate reconnect logic (reconnect = the next request), and a 1–2 s delay is unnoticeable next to 5–20 s generations.

Invariant: unsaved drafts are stored separately from the snapshot and are never overwritten by it.

## Consequences

- Good: less code on the client and the server; no streaming setup in the Vite proxy; no separate SSE test — `fastify.inject` is enough.
- Bad: update delay of up to ~2 s; extra traffic (the full board every 1–2 s — a few KB for 10–20 shots, negligible locally); in a real system the load grows with the number of open tabs.
- Revisit when: many users work at once or boards have hundreds of shots (first: conditional requests with ETag / `If-None-Match` or a `since` cursor); a delay under 1 s is needed, or several people edit together (then SSE with pub/sub between server instances).

## More Information

- ADR-003 (lock editing during generation) — together they remove "event vs local edit" races.
- `docs/backlog-additions.md` — section "Scale".
