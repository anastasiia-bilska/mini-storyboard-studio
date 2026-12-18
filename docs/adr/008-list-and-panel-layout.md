---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-008: A "shot list with thumbnails + selected shot panel" layout instead of a card grid

## Context and Problem Statement

The assignment: "Shots are cards, in order. Each card has: status, 'Generate again', editing, take selection, and 'Approve'"; "when results arrive, the page must not jump"; "someone who sees the tool for the first time understands what is going on within a few seconds". The ready Codex design is a single workspace: the shot list on the left, a 9:16 preview with a strip of takes in the center, details and editing on the right; actions only for the selected shot. A literal reading of the assignment may see this as a mismatch.

## Decision Drivers

- A stable layout without jumps.
- The state of the whole scene is clear at a glance.
- A ready mockup, no new design.
- The full path from a scene to approval without leaving the board.

## Considered Options

1. **The design as is** — the list row is text only.
2. **The design + a 9:16 thumbnail in each row**, actions only in the panel.
3. **Option 2 + "Generate again" in each row** — duplicates "Retry failed (N)" and the button in the panel.
4. **A grid of full cards with all actions** — 2+ h and a new mockup; nine 9:16 cards with takes and forms either don't fit or jump during editing.

## Decision Outcome

**Chosen option: 2**, because the thumbnails let you take in the whole storyboard at a glance, and the panel gives room for a large frame and for editing without jumps; the assignment grades the result (the path and the clarity), not the shape of the card.

The thumbnail sits in a fixed 9:16 slot: the approved take; if there is none, the latest finished one; if there is none, a placeholder with the status. The target is a width of 1280 px and up; the mobile view is postponed.

## Consequences

- Good: the ready mockup is used; the page doesn't jump; ~10–15 min beyond the design.
- Bad: formally these are not "cards with buttons"; actions are available only for the selected shot. The interpretation should be explained in the README section "Decisions and trade-offs" (written by the author).
- Revisit when: users often do the same action on many shots in a row (then quick actions in the row or bulk actions with selection), or a mobile view is needed.

## More Information

- `docs/design-review.md`; mockups 04, 21.
