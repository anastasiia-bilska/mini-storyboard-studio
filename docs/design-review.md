# Review of the Codex Design mockups against the assignment and decisions (2026-12-17)

Source: the Codex Design project "Anya · Scene board", locally at `http://127.0.0.1:61974/?project=41324fa9-c5c0-47a6-b99f-0d6b2d818377`, mockups at `…/projects/41324fa9-c5c0-47a6-b99f-0d6b2d818377/asset/NN-*.html` (22 files). The design follows the **old** decisions (SSE, editing during generation, `cancelled`, light + dark theme), so some screens contradict ADR-002 and ADR-003.

Theme: **dark only** (`createTheme({ palette: { mode: 'dark' } })`), no switcher. Reference: `21-dark.html`.

## Layout (from `00-guide.html`)

One workspace with no long scrolling: on the left, the list of all shots with statuses; in the center, a fixed 9:16 preview with a strip of takes and explicit approval; on the right, shot details (action, line, setting, cast, extras, collapsed prompt) and in-place editing. At the top: progress "N of 9 shots approved", generating / queued / failed counters, "Generate all (N)", "Retry failed (N)", and an event banner in a fixed spot. Background events do not switch the selected shot and do not take focus.

## Screens

| Mockup | What it shows | Decision |
|---|---|---|
| 04-board, 21-dark | Main workspace | **We build it** (dark theme) |
| 01-empty | Empty state, scene paste, "Use example" | **We build it** |
| 02-splitting | "AI is correcting the response · attempt 2 of 3" | **We build it** (the attempt counter is part of the required minimum) |
| 03-validation | Per-shot errors from the last attempt, "Try again" | **We build it** |
| 05-error-take | Take 2 failed, take 1 of the current version can be approved | **We build it** |
| 07-old | "Before edit" takes, approval blocked | **We build it, with changes**: remove "Pending takes were cancelled" and the Cancelled status |
| 09-complete | All approved, "Remove approval" | **We build it** without the Scene preview button |
| 15-edit-invalid | Draft field errors (word counter "18 words; maximum 15") | **We build it**, with shared validators from `shared` |
| 12-provider-key | Missing / invalid key | **We build it** (required minimum) |
| 13-provider-down | Provider unavailable | **We build it as one generic message** with the reason, for any failed call |
| 14-provider-rate | 429 as separate text | If time allows |
| 06-edit | Editing during generation, "Saving changes will cancel 2 pending generations" | **We change it** per ADR-003: while a shot has a queued/generating take, "Edit" is unavailable with a hint; remove the cancellation warning |
| 08-offline | "Reconnecting…", Reconnect button | **We change it** per ADR-002: when polling fails, a banner "No connection to the server, retrying…" with no button; drafts stay |
| 16-reorder | Drag and drop and Move up/down | **Built**: ADR-029 |
| 17-preview, 19-preview-gap | Scene player (Play/Pause, scrub, "Preview from here") | **Built**: ADR-030 |
| 18-projects | Project catalog | **We build it minimally** as a "Scenes" switcher: a list of scenes with progress + "New scene", the scene in the URL. Search, pagination, deletion go to the backlog |
| 10-narrow, 11-laptop | 390 px with a Drawer, 1280 px | Mobile is **deferred**; the target is widths from 1280 px |
| 20-light | Light theme | **We don't build it**: dark only |

Small items from the header: the bell and activity log, the theme switcher, "Scene & history" as attempt history: we remove or defer them. We keep viewing the scene text (agreed earlier).

## What the design adds to the data model and decisions

- **"Not started" status** for a shot with no takes: the answer to open question 4. Together with the four from the assignment, that makes 5 states in the list; we remove `Cancelled`.
- **Shot `title`** ("Arrival", "At the table"): the schema doesn't have it. Options: an optional field from the LLM, or derived from the action.
- **`shot_type`**: the mockups use `wide`, `medium`, `close_up`, `insert`; agree on the enum.
- **Drafts "kept in this browser"**: the design already assumes localStorage for the scene text and shot edits (open question 9).
- **"Retry failed (N)"**: a bulk retry of failed shots; not discussed in the decisions, but it's the same "add a take" call. Cheap.
- **"Remove approval"** and the **"To review"** filter: not from the assignment, but cheap.
- **"Generating · 00:42 elapsed"** with no percentages or ETA: consistent with honest progress.
- `00-guide.html` says "Material UI Core": the same outdated name; the correct one is `@mui/material`.

## Risk to matching the assignment (resolved)

The assignment: "Shots are cards in order. Each card has: status, "Generate again", editing, take selection, and approval." The design has a list + one open panel.

Decision: we keep the design's layout and add to each list row a 9:16 thumbnail in a fixed slot (approved take → latest ready take → placeholder with status). Action buttons are only in the selected shot's panel.
