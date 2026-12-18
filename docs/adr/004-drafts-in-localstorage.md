---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-004: Keep unsaved drafts in localStorage and keep them out of generation

## Context and Problem Statement

The assignment: "Nothing is lost after a page reload." Server state (scenes, shots, takes, approvals) is already stored in the DB, but the text of a new scene before the split and unsaved shot edits exist only in the browser. The Codex mockups ("Draft kept in this browser") expect them to survive a reload. Separately, ADR-003 locks editing during generation, so starting generation of a shot with an open draft would switch the form to read-only with unsaved text and generate a version Anya is already changing.

## Decision Drivers

- Nothing is lost: not after a reload, and not after a save error or a conflict.
- Generation never runs on a version Anya has already started changing.
- One forgotten draft does not block work on the rest of the scene.
- Minimal code; no auth and no server-side drafts in the assignment.

## Considered Options

1. **React state only** — drafts vanish on reload; contradicts the assignment and the mockups.
2. **localStorage** — drafts survive a reload in this browser.
3. **Server-side drafts (autosave to the DB)** — right for production, but needs a link to a user, which doesn't exist.

For the interaction with generation: (a) block bulk actions while there is at least one draft; (b) bulk actions skip shots with drafts; (c) allow generating a stale version.

## Decision Outcome

**Chosen option: 2 and sub-option (b)**, because it is the least code that delivers "nothing is lost", and skipping individual shots keeps one forgotten draft from blocking the scene.

- Keys: `draft:new-scene` and `draft:shot:<shotId>` → `{ baseVersion, action, line, setting }`.
- A draft exists only when it actually differs from the server values; if the values are changed back, the key is removed.
- Clearing: after a successful save, "Cancel", or a successful scene split. On a validation error, a provider failure, a save error, or a conflict, the draft stays.
- Saving sends `baseVersion`; if the shot version on the server differs — 409 "Shot changed since this draft", and the draft stays with a "Discard draft" button.
- Background updates (ADR-002) never overwrite a draft.
- Generation: on a shot with a draft, "Generate new take" is disabled with the hint "Save or discard changes first". "Generate all (N)" and "Retry failed (N)" count and send only shots without drafts, with a hint about the skipped ones. The server accepts a list of IDs and drops the ones that don't apply on its own (for generate all — shots that have takes; for retry — shots whose latest take did not fail), so pressing again does not duplicate anything. The server knows nothing about drafts.
- Abandoned drafts are not cleaned up automatically: the code has a `ponytail:` comment with the ceiling (~5 MB per domain ≈ 5,000 drafts of ~1 KB each).

## Consequences

- Good: meets the assignment without server changes; the LLM key never reaches the browser; tests at the React Testing Library level (restore after remount, clear after save, draft kept on 409 and on error).
- Bad: drafts live only in one browser and profile; script text sits in plain form in the browser profile; a shot with a forgotten draft silently drops out of bulk actions (softened by the hint and the "Unsaved draft" status in the row).
- Revisit when: auth and several users appear, or scripts are confidential (production) — then server-side drafts tied to the user and cleared on logout; or localStorage actually nears its limit — then TTL cleanup by `updatedAt`.

## More Information

- ADR-002 (polling), ADR-003 (lock editing during generation).
- `docs/backlog-additions.md` — "Scale" → "Drafts".
