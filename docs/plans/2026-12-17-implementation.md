# Mini Storyboard Studio — implementation plan

> **For agents:** required sub-skill — superpowers:subagent-driven-development (recommended) or superpowers:executing-plans. Steps are marked with checkboxes (`- [ ]`).

**Goal:** a tool where Anya pastes a scene, gets a validated LLM shot list, generates frames through a simulator with a 3-slot queue, and approves the best takes on one board.

**Architecture:** npm workspaces `shared` / `server` / `client`.
- `shared` — Zod schemas, rules and pure functions with no I/O.
- `server` — Fastify. Services: LLM split with a 1+2 loop, a generation pool with recovery. All SQLite access goes through `db.ts`.
- `client` — React + Vite + MUI (dark theme only). Polls `GET /api/board` and sends commands over HTTP.

**Stack:** TypeScript, Node ≥ 22.13 (24 recommended), Fastify, Zod 4, `node:sqlite`, React, Vite, `@mui/material`, Vitest, React Testing Library, Playwright, `tsx`, `concurrently`.

**Spec:** the assignment (PDF), `docs/adr/` (ADR 002–025; order — ADR-020), `docs/design-review.md`. If the working notes disagree with an ADR, the ADR wins.

## Global constraints

- `npm install && npm run dev` in a clean folder starts with no errors. Playwright does not download browsers during `postinstall`.
- `engines: { "node": ">=22.13" }`, `.nvmrc`: `24`, `.npmrc`: `engine-strict=true` (ADR-011, ADR-025).
- The LLM key lives only in the server `.env`. It never reaches the browser, API responses or logs.
- TDD: first the test fails precisely because the behavior is missing (Red), then the minimal implementation (Green). If a test is green right away, find out why.
- `random`, `sleep`, the LLM client and `fetch` are passed in as dependencies. No global fake timers.
- UI in English, MUI dark theme only (`palette.mode: 'dark'`), width from 1280 px.
- New dependencies — only those named in the tasks. Before installing, check the origin of each one: the author's requirement is no Russian ties. In doubt → stop and ask.
- Commit after each task. Before **every** commit, run:
  ```bash
  git config user.email
  printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^username='
  ```
  Both values must match the personal ones from the working notes. Otherwise, or if anything is ambiguous — stop. No `git push` and no `gh repo create` without the author's explicit consent.
- The assistant does not write the "Decisions and trade-offs" text or `AGENT_LOG.md`. When the author corrects it, it reminds her to add an entry to AGENT_LOG (ADR-021).
- Everything below the cutoff that we did not get to is listed in the README as "not implemented (time)" with a link to the ADR (ADR-020).

## Review focus

The cases most likely to bite and easiest to leave without a test. Each is pinned by a test in the task that owns the relevant code:

1. A double click on "Generate all" does not create extra takes → Task 7.
2. The server restarts mid-generation: `generating` → `error` "Interrupted by server restart", `queued` are recovered in queue order → Task 6.
3. An LLM timeout or network failure does not count as a correction attempt and is not retried automatically → Task 5.
4. Editing a shot with a `queued` take → 409. The check runs in the same transaction as the write → Task 4.
5. Approving a `done` take of an old shot version is rejected. Saving with no actual changes does not bump the version → Task 4.

---

## Tier 0 — assignment requirements (~6 h)

### Task 1: Monorepo scaffold (~30 min)

**Files:**
- Create: `package.json`, `.npmrc`, `.nvmrc`, `.gitignore` (extend), `.env.example`, `tsconfig.base.json`, `vitest.config.ts`
- Create: `shared/package.json`, `shared/src/index.ts`, `server/package.json`, `server/src/index.ts`, `client/package.json`, `client/vite.config.ts`, `client/index.html`, `client/src/main.tsx`

**Interfaces:**
- Packages: `@studio/shared`, `@studio/server`, `@studio/client`.
- Root scripts:
  - `dev` — `concurrently` with `server` (`tsx watch src/index.ts`) and `client` (`vite`);
  - `test` — `vitest run`;
  - `test:e2e` — `playwright test`;
  - `smoke:llm` — `tsx server/scripts/smoke-llm.ts`.
- The server listens on `PORT` (default `3001`). Vite proxies `/api` → `http://localhost:3001`.
- `.env` lives in the repository root. The server reads it via `process.loadEnvFile` and does not crash if the file is missing.
- `.env.example`: `GEMINI_API_KEY=`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `DB_PATH=data/studio.db`, `PORT=3001`.
- `.gitignore`: `node_modules/`, `.env`, `data/`, `dist/`, `test-results/`, `playwright-report/`.
- Vitest: three projects. `client` runs in the `jsdom` environment.

- [ ] **Step 1:** Check the origin of the dependencies: `fastify`, `zod`, `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@mui/material`, `@emotion/react`, `@emotion/styled`, `typescript`, `tsx`, `concurrently`, `vitest`, `jsdom`, `@testing-library/react`, `@playwright/test`. The result is an "ok / doubt" list for the author; on any doubt — stop.
- [ ] **Step 2:** Create the scaffold files and one placeholder test in `shared/src/index.test.ts`: `expect(1).toBe(1)`.
- [ ] **Step 3:** Run `npm install && npm test`. Expected: 1 passed.
- [ ] **Step 4:** Run `npm run dev`. Expected: Vite serves an empty page with a dark background, the server listens on 3001, no errors in either process.
- [ ] **Step 5 (the author):** Create `AGENT_LOG.md` and record the assistant's mistakes from the decision-grilling session (ADR-021).
- [ ] **Step 6:** Check identity (see "Global constraints") and commit `chore: scaffold npm workspaces`.

### Task 2: Acceptance E2E (Red) (~25 min)

**Files:**
- Create: `playwright.config.ts`, `e2e/global-setup.ts`, `e2e/storyboard.spec.ts`

**Interfaces:**
- `webServer`: command `npm run dev`, env `STUDIO_TEST_MODE=e2e`, `DB_PATH=data/e2e.db`, `reuseExistingServer: false`.
- `globalSetup` deletes `data/e2e.db` via `fs.rm(..., { force: true })`.
- The server test mode is implemented in Task 7:
  - the LLM stand-in returns 9 fixed valid shots;
  - simulator delay 50–200 ms;
  - **the first take of shots 2 and 5** fails, all later takes succeed.
- Browser: `npx playwright install chromium`. We do not add this to `postinstall`, only describe it in the README.

- [ ] **Step 1: Write the test** `Anya goes from scene to all shots approved`. Selectors by role and label only:
  ```ts
  await page.goto('/');
  await page.getByLabel('Scene text').fill(SCENE_FROM_TZ);
  await page.getByRole('button', { name: 'Split into shots' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(9);
  await page.getByRole('button', { name: /Generate all/ }).click();
  await expect(page.getByText('Failed', { exact: true })).toHaveCount(2, { timeout: 15_000 });
  // for Shot 2 and Shot 5: select the row → "Generate new take" → wait for Done
  // for each of the 9 shots: select the row → "Approve"
  await expect(page.getByText('9 of 9 shots approved')).toBeVisible();
  await page.reload();
  await expect(page.getByText('9 of 9 shots approved')).toBeVisible();
  ```
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: FAIL on `getByLabel('Scene text')`, because the field does not exist yet.
- [ ] **Step 3:** Commit `test: add e2e acceptance scenario (red)` (with the identity check).

### Task 3: `shared` — schema, types, rules (~30 min)

**Files:**
- Create: `shared/src/schema.ts`, `shared/src/rules.ts`, `shared/src/types.ts`
- Tests: `shared/src/rules.test.ts`, `shared/src/schema.test.ts`

**Interfaces (source of truth for all tasks):**
```ts
// schema.ts (Zod 4)
ShotSchema = z.object({
  n: z.int().min(1),
  duration: z.number(),
  characters: z.array(z.string()),
  extras: z.array(z.string()).default([]),
  action: z.string().min(1),
  line: z.object({ speaker: z.string(), text: z.string().min(1) }).nullable(),
});
LlmResponseSchema = z.object({ shots: z.array(ShotSchema).min(1) });
type LlmShot = z.infer<typeof ShotSchema>;

// rules.ts
countWords(text: string): number                // split on whitespace; "weren't" = 1
maxWords(duration: number): number               // Math.floor(duration * 2.5)
type Issue = { shot: number | null; field: string; message: string };
validateShots(shots: LlmShot[], characterIds: string[]): Issue[]
validateShotEdit(edit: { action: string; line: LlmShot['line'] }, shot: { duration: number; characters: string[] }, characterIds: string[]): Issue[]

// types.ts
type TakeStatus = 'queued' | 'generating' | 'done' | 'error';
type ShotStatus = 'not_started' | TakeStatus;
type Take = { id: string; shotId: string; shotVersion: number; status: TakeStatus; imageUrl: string | null; error: string | null; queuedAt: number; startedAt: number | null; finishedAt: number | null };
type Attempt = { n: number; errors: string[]; tokens: number | null; ms: number };
type SplitRecord = { status: 'running' | 'done' | 'failed'; attempts: Attempt[]; failure: string | null; currentAttempt: number; dialogueCheck?: 'ok' | 'skipped' }; // dialogueCheck — from Tier 1
type Shot = LlmShot & { id: string; sceneId: string; version: number; approvedTakeId: string | null; title: string | null; shotType: string | null; setting: string | null };
type ShotView = Shot & { status: ShotStatus; takes: (Take & { beforeEdit: boolean })[] };
type BoardSnapshot = {
  llmConfigured: boolean;
  scenes: { id: string; title: string; shots: number; approved: number }[];
  scene: { id: string; text: string; split: SplitRecord } | null;
  shots: ShotView[];
  progress: { approved: number; total: number };
  counts: { queued: number; generating: number; failed: number };
};
```
Error texts are fixed: `Duration ${d} s; allowed 2–6`, `Unknown character "${id}"`, `${w} words; maximum ${max}`, `Speaker "${id}" is not in this shot's characters`.

- [ ] **Step 1: Tests** (`rules.test.ts`):
  - `countWords("You weren't supposed")` → `3`;
  - `maxWords(6)` → `15`, `maxWords(2)` → `5`;
  - duration 1 and 7 gives an issue with `field: 'duration'`; 2 and 6 — no issues;
  - 6 s and 15 words — ok; 16 words — `16 words; maximum 15`;
  - `characters: ['waiter']` → `Unknown character "waiter"`; `extras: ['waiter']` → ok;
  - `line.speaker = 'maya'` with `characters: ['claire']` → an issue about the speaker;
  - `line: null` → ok.

  `schema.test.ts`: missing `extras` → `[]`; `duration: "4"` → parse error.
- [ ] **Step 2:** `npm test -- shared`. Expected: FAIL (modules missing).
- [ ] **Step 3:** Implement per the interfaces. `validateShotEdit` uses the same word and speaker rules, without the verbatim check (ADR-006).
- [ ] **Step 4:** `npm test -- shared` → PASS.
- [ ] **Step 5:** Commit `feat(shared): shot schema and validation rules`.

### Task 4: DB and board service (~40 min)

**Files:**
- Create: `server/src/db.ts`, `server/src/board.ts`
- Tests: `server/src/board.test.ts` (SQLite in a temp file via `fs.mkdtemp`)

**Interfaces:**
- `openDb(path: string): Db`:
  - creates the file's folder;
  - `CREATE TABLE IF NOT EXISTS` for `characters`, `scenes`, `shots`, `takes`;
  - seeds the two characters from the assignment (`INSERT OR IGNORE`).
- The columns `shots.title`, `shot_type`, `setting` are created right away (nullable), so Tier 2 needs no migration.
- `scenes` stores `split_status`, `attempts` (JSON) and `split_failure`.
- `takes.seq INTEGER PRIMARY KEY AUTOINCREMENT` — FIFO order.
- `Db` is a set of functions, no ORM: `createScene`, `setSplit`, `insertShots`, `listCharacters`, `getShot`, `listTakes`, `insertTake`, `setTakeStatus`, `updateShot`, `setApproval`, `close`. Every mutation with several writes — `BEGIN … COMMIT`.
- `board.ts`:
  - `shotStatus(takes: Take[]): ShotStatus` — status of the latest take, or `not_started`;
  - `getSnapshot(db, sceneId: string | null, llmConfigured: boolean): BoardSnapshot`;
  - `editShot(db, shotId, { baseVersion, action, line }): { ok: true } | { ok: false; code: 409 | 400; message: string }`;
  - `approve(db, shotId, takeId)`: the same result type.

- [ ] **Step 1: Tests:**
  - `editShot` with a `queued` take → `{ ok: false, code: 409, message: 'Editing is available after generation finishes' }`, the shot is unchanged;
  - mismatched `baseVersion` → 409 `Shot changed since this draft`;
  - an actual change → `version` +1, `approvedTakeId` = null, the old `done` take has `beforeEdit: true`;
  - saving the same values → the version does not change;
  - `approve` of a take with `shotVersion` < `version` → 400; of an `error` take → 400; a `done` take of the current version → ok, `progress.approved` = 1;
  - approving another take replaces the previous one;
  - `db.close()` → `openDb` on the same file → the snapshot is the same.
- [ ] **Step 2:** `npm test -- server` → FAIL.
- [ ] **Step 3:** Implement. The active-take and version checks run in the same transaction as the `UPDATE`.
- [ ] **Step 4:** `npm test -- server` → PASS.
- [ ] **Step 5:** Commit `feat(server): sqlite store and board service`.

### Task 5: Gemini LLM client and the 1+2 split loop (~50 min)

**Files:**
- Create: `server/src/llm/gemini.ts`, `server/src/llm/prompt.ts`, `server/src/split.ts`
- Tests: `server/src/llm/gemini.test.ts`, `server/src/split.test.ts`

**Interfaces:**
```ts
type LlmMessage = { role: 'user' | 'model'; text: string };
type LlmReply = { text: string; tokens: number | null };
type LlmClient = (system: string, messages: LlmMessage[]) => Promise<LlmReply>;
class LlmCallError extends Error { reason: 'timeout' | 'network' | 'http' }   // message — the reason as is, without the key
createGeminiClient(opts: { apiKey: string; model: string; timeoutMs?: number; fetch?: typeof fetch }): LlmClient

splitScene(
  deps: { llm: LlmClient; now: () => number },
  input: { sceneText: string; characters: { id: string; name: string; look: string; outfit: string }[] },
  onAttempt: (attempts: Attempt[], current: number) => void,
): Promise<{ ok: true; shots: LlmShot[]; attempts: Attempt[] } | { ok: false; attempts: Attempt[]; failure: string }>
```
- Gemini REST:
  - `POST https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, header `x-goog-api-key`;
  - `generationConfig.responseMimeType = 'application/json'`, schema — `z.toJSONSchema(LlmResponseSchema)`;
  - tokens — `usageMetadata.totalTokenCount`;
  - 30 000 ms timeout via `AbortController`.

  Check the exact schema field name (`responseJsonSchema` or `responseSchema`) in the current docs during the smoke run.
- `prompt.ts`: a system instruction with the assignment's rules and the word budget (`floor(duration × 2.5)`); characters are passed as JSON; lines are not shortened but split across shots; extras go into `extras`. The correction message lists the errors and asks to "return the full corrected list".
- The loop (ADR-014):
  1. At most 3 calls.
  2. Each response goes through `JSON.parse` → `LlmResponseSchema` → `validateShots`. A failure at any stage is an attempt with `errors`, which goes back into the conversation.
  3. `LlmCallError` immediately gives `{ ok: false, failure: 'LLM call failed: <reason>' }`. Such a failure is recorded in `attempts` with its own error, but does not count as a correction attempt and is not retried.

- [ ] **Step 1: Tests** `split.test.ts`, with a fake `LlmClient` that returns the given responses in order:
  - valid on the first call → `ok`, `attempts.length === 1`, `tokens` kept;
  - invalid (7 s) → valid → `ok`, 2 attempts; the second message contains `Duration 7 s; allowed 2–6`; the conversation includes the model's reply (`role: 'model'`);
  - invalid three times → `ok: false`, `attempts.length === 3`, the last one's `errors` holds the concrete issues, no 4th call;
  - non-JSON (`"Sure! Here are…"`) → an attempt with a format error, the loop continues;
  - `LlmCallError('timeout')` on the 1st call → `ok: false`, `failure` contains `timeout`, exactly 1 call.

  `gemini.test.ts` (fake `fetch`):
  - the URL contains the model;
  - the body contains `responseMimeType`;
  - the key is sent only in the header;
  - a `fetch` that never resolves, with `timeoutMs: 10`, gives `LlmCallError` with `reason: 'timeout'`;
  - HTTP 429 gives `reason: 'http'` with the status text.
- [ ] **Step 2:** `npm test -- server` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test -- server` → PASS.
- [ ] **Step 5:** Commit `feat(server): gemini client and 1+2 correction loop`.

### Task 6: Simulator, 3-slot pool, recovery (~40 min)

**Files:**
- Create: `server/src/generation/simulator.ts`, `server/src/generation/pool.ts`, `server/src/generation/recovery.ts`
- Tests: `server/src/generation/pool.test.ts`, `server/src/generation/recovery.test.ts`

**Interfaces:**
```ts
type Decide = (take: Take) => { ms: number; fail: boolean };
defaultDecide(random: () => number): Decide          // ms = 5000 + random()*15000; fail = random() < 0.2
simulateTake(take: Take, deps: { decide: Decide; sleep: (ms: number) => Promise<void> }): Promise<string>
  // success → `https://picsum.photos/seed/${take.id}/360/640`; fail → throw new Error('Generation failed')
createPool(opts: { limit: number; run: (takeId: string) => Promise<void> }): { enqueue(takeId: string): void; active(): number }
startGeneration(db: Db, deps: { decide: Decide; sleep: ... }): { enqueue(takeId: string): void }
  // run: setTakeStatus generating → simulateTake → done(url) | error(message); one failure does not stop the pool
recover(db: Db, pool): void
  // generating → error 'Interrupted by server restart'; queued → pool.enqueue in seq order
```

- [ ] **Step 1: Tests:**
  - 9 jobs with manual deferred `sleep` → `active()` never exceeds 3; jobs start in `enqueue` order; when one finishes, the 4th starts right away;
  - one job throws → the other 8 finish;
  - `defaultDecide(() => 0)` → `{ ms: 5000, fail: true }`; `defaultDecide(() => 0.5)` → `{ ms: 12500, fail: false }`;
  - the success URL matches `/^https:\/\/picsum\.photos\/seed\/[\w-]+\/360\/640$/`;
  - `recover`: a DB with one `generating` and two `queued` (seq 5, 3) → the first becomes `error` with the text `Interrupted by server restart`, and `enqueue` is called for seq 3, then 5.
- [ ] **Step 2:** `npm test -- server` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test -- server` → PASS.
- [ ] **Step 5:** Commit `feat(server): simulated generation, 3-slot fifo pool, restart recovery`.

### Task 7: HTTP API, test mode, server startup (~45 min)

**Files:**
- Create: `server/src/app.ts`, `server/src/test-mode.ts`
- Modify: `server/src/index.ts`
- Tests: `server/src/app.test.ts` (`fastify.inject`, temp SQLite file)

**Interfaces:**
- `buildApp(deps: { db: Db; llm: LlmClient | null; generation: { enqueue(id: string): void } }): FastifyInstance`
- Routes:
  - `GET /api/board?scene=<id>` → `BoardSnapshot`. Without `scene` it returns the latest scene. The LLM key is not in the response.
  - `POST /api/scenes { text }`:
    - `llm` = null → 503 `{ code: 'NO_API_KEY', message: 'Add GEMINI_API_KEY to .env and restart the server' }`;
    - otherwise it creates the scene, starts `splitScene` in the background and responds right away with 202 `{ sceneId }`;
    - `onAttempt` writes progress to the scene.
  - `POST /api/scenes/:id/split` — "Try again" for a failed split, the same 202.
  - `POST /api/generate { shotIds: string[], mode: 'all' | 'one' }`:
    - `all` queues only shots with no takes;
    - `one` adds a take to each of the given shots;
    - shots with an active take are skipped;
    - response `{ enqueued: number }`.
  - `PATCH /api/shots/:id { baseVersion, action, line }` → `editShot`; 409 or 400 with `{ message }`.
  - `POST /api/shots/:id/approve { takeId }` → `approve`.
- `index.ts`:
  1. `loadEnvFile`;
  2. `openDb(DB_PATH)`;
  3. unfinished splits: `running` → `failed` with `Interrupted by server restart`;
  4. `startGeneration` + `recover`;
  5. `listen(PORT)`.
- Test mode: `STUDIO_TEST_MODE=e2e` → `llm` = a fake with 9 fixed valid shots; `decide` = 50–200 ms; the first take of shots with `n` 2 and 5 fails.

- [ ] **Step 1: Tests:**
  - `POST /api/scenes` with a fake LLM → 202; the snapshot shows `split.status`: `running` → `done` and 9 shots with status `not_started`;
  - `llm: null` → 503 with `NO_API_KEY`; the body does not contain the key string;
  - `POST /api/generate { mode: 'all' }` twice → 9 takes in total, the second call gives `enqueued: 0`;
  - `PATCH` of a shot with a `queued` take → 409;
  - `approve` of an old take → 400;
  - restart: `app.close()` → `buildApp` on the same file → `GET /api/board` returns the same shots, takes and approvals.
- [ ] **Step 2:** `npm test -- server` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → all PASS.
- [ ] **Step 5:** Commit `feat(server): http api, e2e test mode, startup recovery`.

### Task 8: Client — polling, empty state, split states (~45 min)

**Files:**
- Create: `client/src/api.ts`, `client/src/useBoard.ts`, `client/src/App.tsx`, `client/src/components/SceneInput.tsx`, `client/src/components/SplitStatus.tsx`, `client/src/components/ConnectionBanner.tsx`
- Create: `shared/src/format.ts`; test `shared/src/format.test.ts`

**Interfaces:**
- `useBoard(sceneId: string | null): { board: BoardSnapshot | null; offline: boolean; refresh(): Promise<void> }`:
  - polling every 1500 ms;
  - `refresh()` right after each command;
  - after a failed request `offline = true`, polling continues.
- `formatAttemptSummary(attempts: Attempt[]): string`:
  - `Split on attempt 1 of 3 · 812 tokens`;
  - `Split on attempt 2 of 3 · 3 issues fixed · 1630 tokens`.
- UI texts:
  - the `Scene text` field, the `Use example` and `Split into shots` buttons;
  - during the split: `AI is correcting the response · attempt N of 3`;
  - failed split: `Validation failed · attempt 3 of 3` with a list of issues per shot, the scene text and `Try again`;
  - call failure: `LLM call failed: <reason>` + `Try again`;
  - no key (`llmConfigured: false`): an explanation of what to put in `.env`;
  - offline: the banner `No connection to the server, retrying…` in a fixed spot, no button.

- [ ] **Step 1: Test** `format.test.ts` with the two strings above (token sums, and `issues fixed` = the sum of `errors` of the previous attempts).
- [ ] **Step 2:** `npm test -- shared` → FAIL; implement; → PASS.
- [ ] **Step 3:** Implement the components. `ThemeProvider` with `createTheme({ palette: { mode: 'dark' } })` + `CssBaseline`.
- [ ] **Step 4:** Check by hand with `npm run dev`, with and without the key: empty state → split → attempt summary; without the key — the explanation; the page does not jump.
- [ ] **Step 5:** Commit `feat(client): polling board, empty state, split states`.

### Task 9: Client — board workspace (~60 min)

**Files:**
- Create: `client/src/components/BoardHeader.tsx`, `ShotList.tsx`, `ShotPanel.tsx`, `TakeStrip.tsx`, `ShotEditor.tsx`

**Interfaces:**
- Layout per `21-dark.html` (`docs/design-review.md`):
  - the shot list on the left;
  - in the center, a 9:16 preview in a fixed slot with a strip of takes;
  - details and editing on the right.
- Header:
  - `${approved} of ${total} shots approved`;
  - counters `generating · queued · failed`;
  - the `Generate all (N)` button, where N is the number of shots with no takes.
- A list row has the `listitem` role and holds `Shot n` and a status. Status labels: `Not started`, `Queued`, `Generating · 00:12` (seconds since `startedAt`), `Done`, `Failed`, plus a separate `Approved` mark.
- Panel:
  - buttons `Generate new take`, `Approve`;
  - an `error` take shows `Generation failed — generate a new take`;
  - a take of an old version has a `Before edit` mark, and `Approve` is disabled for it.
- Editor:
  - fields `Action`, `Line`;
  - errors from `validateShotEdit` under the field (`18 words; maximum 15`);
  - with an active take, the fields are read-only with the hint `Editing is available after generation finishes`;
  - a 409 from the server is shown as text next to it.
- The selected shot is kept in state. Background updates do not change the selection and do not steal focus.

- [ ] **Step 1:** Implement the components.
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: the test runs to the end or fails only on the test mode; fix the cause.
- [ ] **Step 3:** Commit `feat(client): board workspace with takes, approve, edit lock`.

### Task 10: E2E Green and closing Tier 0 (~15 min)

- [ ] **Step 1:** `npm test && npm run test:e2e` → all PASS. Record Red → Green in the notes for AGENT_LOG.
- [ ] **Step 2:** Commit `test: e2e acceptance passes`.

## Docs — reserve, not cut (~1 h)

### Task 11: smoke:llm, README, clean install check

**Files:**
- Create: `server/scripts/smoke-llm.ts`, `README.md`

**Interfaces:**
- `smoke:llm`: the scene from the assignment, 5 runs in a row through the real `createGeminiClient` + `splitScene`. A table in stdout: run, ok/failure, attempt that succeeded, errors by rule, tokens, ms. Without a key — a clear message and exit code 1.
- README (the assistant writes only the technical sections):
  - requirements (Node ≥ 22.13, 24 recommended);
  - running (`cp .env.example .env`, the key, `npm install && npm run dev`);
  - tests (`npm test`, `npm run test:e2e` + `npx playwright install chromium`, `npm run smoke:llm`);
  - a short architecture overview;
  - smoke results;
  - "Not implemented" with links to the ADRs.

- [ ] **Step 1:** Write the script; run `npm run smoke:llm` with the key. Check the Gemini schema field name and the limits in AI Studio.
- [ ] **Step 2:** Write the technical sections of the README.
- [ ] **Step 3:** Check a clean install: `git clone` into a temp folder → `npm install && npm run dev` with no errors. On Node 20 (`npx -p node@20` or nvm) `npm install` must fail with `EBADENGINE`.
- [ ] **Step 4 (the author):** the "Decisions and trade-offs" section (no AI) and tidying up `AGENT_LOG.md`.
- [ ] **Step 5 (the author):** a 1–2 min Loom following the E2E scenario (ADR-022).
- [ ] **Step 6:** Commit `docs: readme, smoke script`.

---

## ✂ Cutoff (~8 h total)

Below — only if time allows, in this order. Each feature either goes all the way with tests or is not started. Each one done is added to the README right away.

## Tier 1 (~40 min)

### Task 12: Verbatim dialogue check (ADR-017)

**Files:**
- Create: `shared/src/dialogue.ts`; test `shared/src/dialogue.test.ts`
- Modify: `server/src/split.ts`, `server/src/app.ts`

**Interfaces:**
- `parseDialogue(sceneText: string): { speaker: string; text: string }[]`:
  - paragraphs are separated by blank lines;
  - regular expression `^([A-Z][A-Z .'-]*):\s`;
  - lines within a paragraph are joined;
  - the speaker is lowercased.
- `compareDialogue(expected, shots: LlmShot[]): Issue | null`:
  - `(speaker, word)` pairs are compared after normalization;
  - error: `Dialogue differs from the scene starting at word N (speaker): expected "…", got "…"`.
- `POST /api/scenes`:
  - a speaker not in the database gives 400 before the LLM is called;
  - if no lines are found, `dialogueCheck: 'skipped'` is written to `SplitRecord`, and the UI shows `No NAME: line dialogue found — dialogue check skipped`.

- [ ] **Step 1: Tests:**
  - the scene from the assignment → exactly 3 lines: `claire`, `maya`, `claire`; the first has 46 words;
  - `LATER.` and `A WAITER sets down…` are not lines;
  - a shortened line → an issue with the word number;
  - reordered lines → an issue;
  - words given to another speaker → an issue;
  - quotes and apostrophes "’" and "'" count as the same.
- [ ] **Step 2:** Red → implement → Green; add the rule to `splitScene` (an error triggers a correction attempt).
- [ ] **Step 3:** Commit `feat: verbatim dialogue check`.

### Task 13: Row thumbnails and "Retry failed (N)"

**Files:**
- Modify: `server/src/app.ts` (`mode: 'retry'` — only shots whose latest take is `error`), `client/src/components/ShotList.tsx`, `BoardHeader.tsx`
- Test: `server/src/app.test.ts`

**Interfaces:**
- The thumbnail is a fixed 9:16 slot: the approved take → the latest finished one → a placeholder with the status.
- The header button is `Retry failed (N)`.

- [ ] **Step 1:** Test: `mode: 'retry'` for 3 shots (failed, done, not_started) → `enqueued: 1`. Red → Green.
- [ ] **Step 2:** UI. Check `npm run test:e2e`.
- [ ] **Step 3:** Commit `feat: row thumbnails, retry failed`.

## Tier 2 (~1 h)

### Task 14: Fields `title`, `shot_type`, `setting`

- Modify: `ShotSchema` — `title: z.string().optional().catch(undefined)`, `shot_type: z.enum(['wide','medium','close_up','insert']).optional().catch(undefined)`, `setting` — the same as `title`. Also modify `prompt.ts` (update `setting` after `LATER`), `db.ts` / `insertShots`, `ShotList` / `ShotPanel`. If there is no `title`, show the first 4 words of `action`.
- [ ] Test: `shot_type: 'drone'` → the field is dropped, no issues, no retry. Red → Green.
- [ ] Commit `feat: optional title, shot type, setting`.

### Task 15: Drafts in localStorage (ADR-004)

**Files:**
- Create: `client/src/drafts.ts`; test `client/src/drafts.test.tsx` (RTL)
- Modify: `SceneInput`, `ShotEditor`, `BoardHeader`

**Interfaces:**
- Keys: `draft:new-scene` (text) and `draft:shot:<shotId>` → `{ baseVersion, action, line, setting }`.
- A draft exists only when there is an actual difference. It is cleared after a successful save, `Cancel` or a successful split. After an error it stays.
- 409 → the text `Shot changed since this draft` and a `Discard draft` button.
- Bulk actions do not send shots with drafts and show the hint `N shot(s) with unsaved changes skipped`. `Generate new take` for such a shot is disabled with the hint `Save or discard changes first`.
- A `// ponytail:` comment about the lack of auto-cleanup (limit ~5 MB).

- [ ] **Tests (3):**
  - the draft is restored after a remount;
  - it is cleared after a successful save;
  - it stays after a 409 and after a network error.

  Red → Green.
- [ ] Commit `feat(client): local drafts`.

### Task 16: Scene switcher (ADR-010)

- MUI dialog `Scenes`:
  - a list with the title (the first line of the scene or `Untitled scene · <date>`) and `N shots · M approved`;
  - a `New scene` button;
  - the current scene in `?scene=<id>`.
- [ ] Test `app.test.ts`: two scenes → `GET /api/board?scene=<id1>` returns only the first one's shots, `scenes.length === 2`. Red → Green.
- [ ] Commit `feat: scene switcher`.

## Tier 3 (~35 min)

### Task 17: Image prompt and "Remove approval"

- `shared/src/prompt.ts`: `buildImagePrompt(shot: Shot, characters: Character[]): string` — shot type, setting, action, the characters' looks and outfits from the database. A collapsed `Image prompt` block in the panel shows the prompt of the current version.
- `DELETE /api/shots/:id/approve` — removes the approval.
- [ ] Tests:
  - the prompt for a shot with `claire` contains `short ash-blonde bob` and `grey suit, white shirt`;
  - `DELETE` → `approvedTakeId` = null, progress −1.

  Red → Green.
- [ ] Commit `feat: image prompt preview, remove approval`.

---

## Submission (the author; the assistant only prepares drafts and a checklist)

- [ ] Create a private repository on the personal account and push — only after explicit consent, with the identity check (ADR-024).
- [ ] Before submission:
  - check the history: no `.env` and no keys (`git log -p | grep -i api_key`);
  - make the repository public;
  - open the link in incognito.
- [ ] The assistant prepares a draft message (ADR-023): link, run command, what was not done, the smoke line, time spent. The author sends it.
