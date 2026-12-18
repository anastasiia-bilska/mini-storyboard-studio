# Mini Storyboard Studio

Paste a scene, let an LLM split it into shots, generate takes for every shot, edit what is wrong, and approve one take per shot.

- **Split:** Gemini turns the scene text into shots. The answer is validated against the assignment's rules; if it is wrong, the model gets the full list of problems and tries again (1 call + up to 2 corrections). If the scene uses the `NAME: text` dialogue format, the model's lines must also match the scene word for word, in order and per speaker ([ADR-017](docs/adr/017-scene-format-dialogue-check.md)).
- **Generate:** image generation is **simulated** as the assignment describes: 5–20 s per take, about one in five fails, at most three run at once, the rest wait in a queue. Frames are placeholders from `picsum.photos`, so they need internet access.
- **Shot list:** every row has a 9:16 thumbnail (the approved take, else the latest finished one, else a placeholder tinted by status) ([ADR-008](docs/adr/008-list-and-panel-layout.md)). The header has `Generate all (N)` for shots without a take of their current version and `Retry failed (N)` for shots whose current take failed; a shot edited after a failed take counts for the first button, not the second ([ADR-027](docs/adr/027-status-from-current-version-takes.md)).
- **Optional shot fields:** the model may also return `title`, `shot_type` (`wide`, `medium`, `close_up`, `insert`) and `setting` ([ADR-006](docs/adr/006-llm-shot-contract.md)). A wrong value is dropped silently and never costs a correction attempt. The list shows the title (or the first four words of the action), the panel shows the shot type and the setting; the prompt asks the model to update the setting after a time jump such as `LATER`.
- **Drafts:** the scene text and unsaved shot edits are kept in `localStorage` (`draft:new-scene`, `draft:scene:<id>` for a failed scene being corrected, `draft:shot:<id>`), so a reload loses nothing ([ADR-004](docs/adr/004-drafts-in-localstorage.md)). A draft exists only while it differs from the saved values; it is cleared by a successful save, by the server accepting the scene, `Cancel` or `Discard draft`, and kept after an error. If the shot changed on the server meanwhile, saving answers `Shot changed since this draft` and the draft stays until Anya discards it. A shot with a draft shows `Unsaved draft` in the list, its `Generate new take` is off, and `Generate all` / `Retry failed` skip it and say how many were skipped. Only the shot's action and line are editable, so the draft does not carry `setting`. Abandoned drafts are never cleaned up (about 5 000 fit in the browser's quota).
- **Scenes:** the `Scenes` button opens a list of all scenes with a short title (the heading, e.g. `Rooftop restaurant`, or `Untitled scene · date`) and `N shots · M approved`, plus `New scene`. The open scene is in the URL as `?scene=<id>`, so a reload opens the same one ([ADR-010](docs/adr/010-minimal-scene-switcher.md)). The generation queue is shared, so switching does not stop it. No search, paging, rename or delete.
- **Image prompt:** a collapsed `Image prompt` block in the shot panel shows what would be sent to a real image model for the current version of the shot: shot type, setting, action, and the look and outfit of the characters in the frame, taken from the character list the database is seeded from ([ADR-006](docs/adr/006-llm-shot-contract.md)). The simulator ignores it; takes do not store a snapshot of it.
- **Edit and approve:** `Remove approval` frees an approved shot. A shot cannot be edited while one of its takes is queued or generating. A take made before an edit is marked `Before edit` and cannot be approved.

## Requirements

- Node.js **22.13 or newer** (24 recommended, see `.nvmrc`). Older Node stops `npm install` (`engine-strict`).
- A Gemini API key for the real split. Without it the app starts, explains what is missing and disables splitting.

## Run

```bash
cp .env.example .env     # then put your key after GEMINI_API_KEY=
npm install
npm run dev
```

- App: http://localhost:5173 (Vite, proxies `/api` to the server).
- API server: http://localhost:3001.
- Data: SQLite file `data/studio.db`, created on first start. Delete it to start from an empty board.
- `.env` and `data/` are git-ignored. The key stays on the server and never reaches the browser.

| Variable         | Default                 | Meaning                   |
| ---------------- | ----------------------- | ------------------------- |
| `GEMINI_API_KEY` | —                       | key from Google AI Studio |
| `GEMINI_MODEL`   | `gemini-3.5-flash-lite` | model used for the split  |
| `DB_PATH`        | `data/studio.db`        | SQLite file               |
| `PORT`           | `3001`                  | API server port           |
| `CLIENT_PORT`    | `5173`                  | Vite port                 |

## Tests

```bash
npm test                              # unit and component tests (Vitest)
npx playwright install chromium       # once, before the first E2E run
npm run test:e2e                      # the full path in a browser (Playwright)
npm run smoke:llm                     # 5 real LLM runs on the assignment scene, needs a key
npm run typecheck && npm run lint && npm run format:check
```

- **E2E** starts its own server and client on ports 3101 and 5273 with a fresh database `data/e2e.db` and `STUDIO_TEST_MODE=e2e`. In that mode the LLM is replaced by a fixed answer with 9 valid shots, generation takes 50–200 ms, and the first take of shots 2 and 5 fails. It follows the assignment's path: split, generate all, retry the two failures, approve all nine, reload.
- **Vitest** has three projects (`shared`, `server`, `client`). The server tests use fake LLM and fake clock; the client tests cover polling and offline handling, split states, take and approval rules, and the editor.
- **`smoke:llm`** prints one row per run: result, the attempt that produced valid shots, the issues the model had to fix (by rule), tokens and time. It exits with code 1 without a key, or when any run fails. It uses real quota, up to 15 requests.

## Architecture

npm workspaces: `shared`, `server`, `client`.

```
shared/   shot schema (Zod), validation rules, types, attempt summary text
server/   Fastify API, SQLite (node:sqlite), Gemini client, generation pool
client/   React + Material UI, dark theme only
```

**Server**

- `db.ts` is the only module that talks to SQLite. Takes carry the shot version they were made for.
- `shared/src/dialogue.ts` finds the `NAME: text` lines of a scene and compares them with the shots' lines after normalisation (case, apostrophes and punctuation ignored). The first difference is reported as `Dialogue differs from the scene starting at word N (speaker): expected "…", got "…"` and goes back to the model like any other issue. `(V.O.)`-style parentheticals after the name and `(quietly)`-style ones inside a line are ignored, and headings, transitions and captions such as `INT. X:`, `FADE IN:`, `CUT TO:`, `MOMENTS LATER:` or `SUPER:` are not speaker lines. A scene without such lines is split without this check, and so is one where a known character speaks in a format the parser cannot read (`Maya: Hi.`, `CLAIRE:Sit.`); the board says which reason it was. Other labels with a colon (`Time: 8pm`) are plain text and do not switch the check off. A speaker who is not in the database (for example `WAITER:`, or a caption the parser takes for a name, such as `LATER THAT NIGHT:`) does not block the split: the scene is split without the check and the board names that speaker ([ADR-028](docs/adr/028-unknown-speaker-warning.md)). A speech continued in a paragraph after a blank line is not part of the line (ADR-017). Anya's manual edits are not checked against the scene.
- `split.ts` runs the correction loop; `llm/gemini.ts` is one `fetch` call with a 30 s timeout and a JSON schema generated from the same Zod schema that validates the answer. A failed call (timeout, network, HTTP error) is reported as such and is not retried.
- `generation/` holds the three-slot FIFO pool. After a restart a split that was still running is marked failed, takes that were generating are marked failed ("Interrupted by server restart"), and queued takes resume in queue order.
- `board.ts` builds the whole board snapshot and applies edit and approve rules inside one transaction, so the UI lock is only a hint.

**API**

| Request                                 | Meaning                                              |
| --------------------------------------- | ---------------------------------------------------- |
| `GET /api/board?scene=`                 | full snapshot: scenes, shots with takes, counters    |
| `POST /api/scenes {text}`               | start a split, `202 {sceneId}`; `503` without a key  |
| `POST /api/scenes/:id/split`            | try a failed split again                             |
| `POST /api/generate {shotIds, mode}`    | queue takes; `mode`: `all`, `one` or `retry`         |
| `PATCH /api/shots/:id`                  | edit action and line with `baseVersion`; 400 or 409  |
| `POST /api/shots/:id/approve {takeId}`  | approve a finished take of the current shot version  |
| `DELETE /api/shots/:id/approve`         | remove the approval of the shot                      |

**Client** follows Feature-Sliced Design without `pages` and `processes` (layers `app`, `widgets`, `features`, `entities`, `shared`; a layer imports only lower layers, each slice exposes its `index.ts`, tests sit in the slice). `client/src/shared` is a layer of the client, not the `@studio/shared` package. The board is refreshed by polling every 1.5 s plus a refresh after each command; a failed poll shows a "No connection" banner and polling goes on.

## LLM smoke results

Not run yet: no API key was available while writing this. Run `npm run smoke:llm` and paste the table here.

## Not implemented

Left out for time; each item has a decision record in [`docs/adr`](docs/adr/README.md).

- The dialogue check covers only the `NAME: text` format; screenplay formats with the name on its own line (Fountain, Final Draft) are split without it.
- Not planned: mobile layout, light theme, reordering shots and the scene preview player ([design review](docs/design-review.md)).

<!-- "Decisions and trade-offs" section: written by the author. -->
