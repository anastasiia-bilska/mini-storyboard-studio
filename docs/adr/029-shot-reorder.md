---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-029: Shot order is changed in a list reorder mode

## Context and Problem Statement

In mockup 16-reorder, Anya reorders shots: she drags a row or presses "up / down". The assignment does not include this, so the feature was postponed. Now there is time, and Anya decided to build it. We need to decide how to store the order without losing takes and approvals.

## Decision Drivers

- The shot id, takes, and approval do not change after reordering.
- The shot number (`n`) is always 1…N with no gaps.
- Reordering can be done without a mouse.

## Considered Options

1. **`PUT /api/scenes/:id/order` with the full list of ids.** The server checks that every shot of the scene is there exactly once and rewrites `n` in one transaction.
2. **`PATCH` of one shot with a new position.** Less data, but the server has to shift the neighbors, and two parallel changes can leave gaps.
3. **A separate order field (`position`) next to `n`.** An extra entity: `n` already defines the order.

## Decision Outcome

**Chosen option: 1**: one request and one transaction, and the order is always complete.

- An icon in the list header turns the mode on. In this mode each row has a drag handle (native HTML5 drag-and-drop, no new dependency) and "Move up / down" buttons.
- While reordering is in progress, the "To review" tab is disabled: the whole list is reordered.
- An incomplete list or a repeated id is a 400; an unknown scene is a 404.

## Consequences

- Good: ids, takes, and approvals stay in place; only `n` changes.
- Bad: mouse dragging does not work on touch screens; the "up / down" buttons remain there.
- Revisit when: a scene has so many shots that the full list in the request gets too large (the limit is 100 now).

## More Information

- Mockup 16-reorder; ADR-008.
