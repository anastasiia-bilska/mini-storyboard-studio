# Architecture Decision Records — Mini Storyboard Studio

Each agreed decision is a separate ADR (MADR, minimal). Statuses: `Proposed`, `Accepted` (after that the decision is not edited; a new ADR is written instead), `Superseded by ADR-NNN`, `Deprecated`.

## Index

| ID | Title | Status | Date |
|---|---|---|---|
| [001](001-material-ui.md) | Material UI as the component library (from the previous session; fix the package name to `@mui/material`) | Accepted | — |
| [002](002-polling-instead-of-sse.md) | Update the board by polling, not via SSE | Accepted | 2026-12-17 |
| [003](003-lock-shot-editing-during-generation.md) | Lock shot editing while the shot has an active take | Accepted | 2026-12-17 |
| [006](006-llm-shot-contract.md) | The LLM shot contract: the assignment's rules, optional fields, in-order dialogue check | Accepted | 2026-12-17 |
| [007](007-llm-errors-minimum.md) | Minimal LLM error handling: no automatic retries and no attempt history | Accepted; partially Superseded by 019 | 2026-12-17 |
| [011](011-sqlite-via-node-sqlite.md) | SQLite via the built-in `node:sqlite` behind a single `db.ts` module | Accepted | 2026-12-17 |
| [012](012-fastify-npm-workspaces.md) | Fastify and npm workspaces `client` / `server` / `shared` | Accepted | 2026-12-17 |
| [013](013-gemini-first-provider.md) | Gemini as the first LLM provider; the app also works without a key | Accepted | 2026-12-17 |
| [014](014-llm-correction-loop.md) | A "1 + 2" correction loop with the full list in the continued conversation | Accepted | 2026-12-17 |
| [015](015-generation-pool-and-recovery.md) | A FIFO pool of three slots with queue recovery from the DB | Accepted | 2026-12-17 |
| [016](016-shot-takes-versions-approval.md) | The "shot → takes with a version" model, status from the latest take, approval of the current version only | Accepted; partially Superseded by 027, 031 | 2026-12-17 |
| [017](017-scene-format-dialogue-check.md) | Verbatim dialogue check only for the `NAME: text` format (refines 006) | Accepted; partially Superseded by 028 | 2026-12-17 |
| [018](018-llm-call-parameters.md) | LLM call parameters: `fetch` without an SDK, JSON schema from Zod, default temperature, 30 s timeout (refines 013) | Accepted | 2026-12-17 |
| [019](019-attempt-summary-with-tokens.md) | A summary of split attempts with tokens, on both success and failure (partially supersedes 007) | Accepted | 2026-12-17 |
| [025](025-npm-engine-strict.md) | `.npmrc` with `engine-strict=true`: stop installation on an old Node (refines 011) | Accepted | 2026-12-17 |
| [026](026-frontend-fsd-lite.md) | Frontend with Feature-Sliced Design without the `pages` and `processes` layers | Accepted | 2026-12-18 |
| [027](027-status-from-current-version-takes.md) | Shot status and "Generate all" count only takes of the current version (partially supersedes 016) | Accepted | 2026-12-18 |
| [028](028-unknown-speaker-warning.md) | An unknown speaker is a warning that skips the verbatim check, not a 400 (partially supersedes 017) | Accepted | 2026-12-18 |
| [031](031-approve-takes-before-edit.md) | A take from before an edit can be approved; it shows its own text (partially supersedes 016) | Accepted | 2026-12-18 |

ADRs 012–016 were recorded from the outcome of decisions made in previous sessions. Check them against the list in `docs/backlog.md` from the previous session: if it has different numbers or decisions that are missing here, reconcile them.
