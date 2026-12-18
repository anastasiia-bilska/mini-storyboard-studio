---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-010: A minimal scene switcher instead of a catalog

## Context and Problem Statement

Anya "gets a scene every day", so a second scene is a normal scenario. The assignment: "nothing is lost". A scene catalog with search and pagination is postponed, but without any way to go back, a new scene either deletes the previous one or hides it. The Codex design has mockup 18 "Projects · open or create" — a simple dialog with a list and a create button.

## Decision Drivers

- Previous scenes are not lost and are reachable from the UI.
- After a reload, the same scene opens.
- Minimal code.

## Considered Options

1. **One scene:** "New scene" deletes the current one after a confirmation — explicit data loss.
2. **"New scene" opens an empty state**, the old one stays in the DB with no access from the UI.
3. **A minimal switcher** based on mockup 18.
4. **A full catalog** with search and pagination — 1+ h.

## Decision Outcome

**Chosen option: 3**, because for ~25 min nothing is lost, and the mockup already exists.

- An MUI "Scenes" dialog (the mockup says "Projects" — renamed, because for us a project is a scene): each row shows a name from the scene's first line ("INT. ROOFTOP RESTAURANT — EVENING" → "Rooftop restaurant"; if that fails — "Untitled scene · date") and the progress "N shots · M approved"; "New scene" at the top.
- The current scene is in the URL as `?scene=id`.
- The queue and generations are shared by all scenes: switching does not stop them.

## Consequences

- Good: delivers "nothing is lost"; cheap.
- Bad: no search, pagination, deletion, or renaming; with hundreds of scenes the list becomes awkward.
- Revisit when: there are more than a few dozen scenes or several users appear — then a full catalog (in the backlog).

## More Information

- `docs/design-review.md` — mockup 18.
