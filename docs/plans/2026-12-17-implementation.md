# Mini Storyboard Studio — план реалізації

> **Для агентів:** обов'язковий підскіл — superpowers:subagent-driven-development (рекомендовано) або superpowers:executing-plans. Кроки позначено чекбоксами (`- [ ]`).

**Мета:** інструмент, у якому Аня вставляє сцену, отримує перевірений LLM-список шотів, генерує кадри через симулятор з чергою на 3 слоти й апрувить найкращі дублі на одній дошці.

**Архітектура:** npm workspaces `shared` / `server` / `client`.
- `shared` — Zod-схеми, правила й чисті функції без I/O.
- `server` — Fastify. Сервіси: розбиття через LLM з циклом 1+2, пул генерацій з відновленням. Увесь доступ до SQLite іде через `db.ts`.
- `client` — React + Vite + MUI (лише темна тема). Опитує `GET /api/board` і надсилає команди через HTTP.

**Стек:** TypeScript, Node ≥ 22.13 (рекомендовано 24), Fastify, Zod 4, `node:sqlite`, React, Vite, `@mui/material`, Vitest, React Testing Library, Playwright, `tsx`, `concurrently`.

**Специфікація:** ТЗ (PDF), `docs/adr/` (ADR 002–025; порядок — ADR-020), `docs/design-review.md`. Якщо робочі нотатки розходяться з ADR, правильним вважаємо ADR.

## Глобальні обмеження

- `npm install && npm run dev` на чистій теці стартує без помилок. Playwright не завантажує браузери під час `postinstall`.
- `engines: { "node": ">=22.13" }`, `.nvmrc`: `24`, `.npmrc`: `engine-strict=true` (ADR-011, ADR-025).
- Ключ LLM живе лише в серверному `.env`. У браузер, відповіді API й логи він не потрапляє.
- TDD: спершу тест падає саме через відсутню поведінку (Red), потім мінімальна реалізація (Green). Якщо тест одразу зелений, з'ясувати чому.
- `random`, `sleep`, клієнт LLM і `fetch` передаються залежностями. Глобальні фейкові таймери не використовуємо.
- Інтерфейс англійською, лише темна тема MUI (`palette.mode: 'dark'`), ширина від 1280 px.
- Нові залежності — лише ті, що вказані в задачах. Перед встановленням перевірити походження кожної: вимога користувачки — жодних російських зв'язків. Сумнів → зупинитися й спитати.
- Комітимо після кожної задачі. Перед **кожним** комітом виконати:
  ```bash
  git config user.email
  printf 'protocol=https\nhost=github.com\n\n' | git credential fill | grep '^username='
  ```
  Обидва значення мають збігатися з особистими з робочих нотаток. Інакше або в разі неоднозначності — стоп. Без явної згоди користувачки ніяких `git push` і `gh repo create`.
- Текстів «Рішення і компроміси» і `AGENT_LOG.md` асистент не пише. Коли користувачка його виправляє, він нагадує внести запис в AGENT_LOG (ADR-021).
- Все, що нижче межі відсікання й не встигли, перелічуємо в README як «not implemented (time)» з посиланням на ADR (ADR-020).

## Фокус рев'ю

Випадки, які найімовірніше вкусять і які легко залишити без тесту. Кожен закріплено тестом у задачі, якій належить відповідний код:

1. Подвійне натискання «Generate all» не створює зайвих дублів → Задача 7.
2. Сервер перезапускається посеред генерації: `generating` → `error` «Interrupted by server restart», `queued` відновлюються в порядку черги → Задача 6.
3. Таймаут або мережевий збій LLM не рахується як спроба виправлення й не повторюється автоматично → Задача 5.
4. Правка шота з `queued`-дублем → 409. Перевірка йде в тій самій транзакції, що й запис → Задача 4.
5. Апрув `done`-дубля старої версії шота відхиляється. Збереження без фактичних змін не підвищує версію → Задача 4.

---

## Рівень 0 — вимоги ТЗ (~6 год)

### Задача 1: Каркас монорепо (~30 хв)

**Файли:**
- Створити: `package.json`, `.npmrc`, `.nvmrc`, `.gitignore` (доповнити), `.env.example`, `tsconfig.base.json`, `vitest.config.ts`
- Створити: `shared/package.json`, `shared/src/index.ts`, `server/package.json`, `server/src/index.ts`, `client/package.json`, `client/vite.config.ts`, `client/index.html`, `client/src/main.tsx`

**Інтерфейси:**
- Пакети: `@studio/shared`, `@studio/server`, `@studio/client`.
- Кореневі скрипти:
  - `dev` — `concurrently` з `server` (`tsx watch src/index.ts`) і `client` (`vite`);
  - `test` — `vitest run`;
  - `test:e2e` — `playwright test`;
  - `smoke:llm` — `tsx server/scripts/smoke-llm.ts`.
- Сервер слухає `PORT` (за замовчуванням `3001`). Vite проксує `/api` → `http://localhost:3001`.
- `.env` лежить у корені репозиторію. Сервер читає його через `process.loadEnvFile` і не падає, якщо файлу немає.
- `.env.example`: `GEMINI_API_KEY=`, `GEMINI_MODEL=gemini-3.5-flash-lite`, `DB_PATH=data/studio.db`, `PORT=3001`.
- `.gitignore`: `node_modules/`, `.env`, `data/`, `dist/`, `test-results/`, `playwright-report/`.
- Vitest: три проєкти. `client` — у середовищі `jsdom`.

- [ ] **Крок 1:** Перевірити походження залежностей: `fastify`, `zod`, `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@mui/material`, `@emotion/react`, `@emotion/styled`, `typescript`, `tsx`, `concurrently`, `vitest`, `jsdom`, `@testing-library/react`, `@playwright/test`. Результат — список «ок / сумнів» для користувачки; за сумніву — стоп.
- [ ] **Крок 2:** Створити файли каркаса й один тест-заглушку в `shared/src/index.test.ts`: `expect(1).toBe(1)`.
- [ ] **Крок 3:** Запустити `npm install && npm test`. Очікування: 1 passed.
- [ ] **Крок 4:** Запустити `npm run dev`. Очікування: Vite віддає порожню сторінку з темним фоном, сервер слухає 3001, в обох процесах немає помилок.
- [ ] **Крок 5 (користувачка):** Створити `AGENT_LOG.md` і внести помилки асистента з сесії допиту рішень (ADR-021).
- [ ] **Крок 6:** Перевірити ідентичність (див. «Глобальні обмеження») і зробити коміт `chore: scaffold npm workspaces`.

### Задача 2: Приймальний E2E (Red) (~25 хв)

**Файли:**
- Створити: `playwright.config.ts`, `e2e/global-setup.ts`, `e2e/storyboard.spec.ts`

**Інтерфейси:**
- `webServer`: команда `npm run dev`, env `STUDIO_TEST_MODE=e2e`, `DB_PATH=data/e2e.db`, `reuseExistingServer: false`.
- `globalSetup` видаляє `data/e2e.db` через `fs.rm(..., { force: true })`.
- Тестовий режим сервера реалізується в Задачі 7:
  - LLM-заміна повертає фіксовані 9 валідних шотів;
  - затримка симулятора 50–200 мс;
  - падає **перший дубль шотів 2 і 5**, усі наступні дублі успішні.
- Браузер: `npx playwright install chromium`. У `postinstall` це не додаємо, лише описуємо в README.

- [ ] **Крок 1: Написати тест** `Anya goes from scene to all shots approved`. Селектори — лише за ролями й підписами:
  ```ts
  await page.goto('/');
  await page.getByLabel('Scene text').fill(SCENE_FROM_TZ);
  await page.getByRole('button', { name: 'Split into shots' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(9);
  await page.getByRole('button', { name: /Generate all/ }).click();
  await expect(page.getByText('Failed', { exact: true })).toHaveCount(2, { timeout: 15_000 });
  // для Shot 2 і Shot 5: вибрати рядок → «Generate new take» → дочекатися Done
  // для кожного з 9 шотів: вибрати рядок → «Approve»
  await expect(page.getByText('9 of 9 shots approved')).toBeVisible();
  await page.reload();
  await expect(page.getByText('9 of 9 shots approved')).toBeVisible();
  ```
- [ ] **Крок 2:** Запустити `npm run test:e2e`. Очікування: FAIL на `getByLabel('Scene text')`, бо поля ще немає.
- [ ] **Крок 3:** Коміт `test: add e2e acceptance scenario (red)` (з перевіркою ідентичності).

### Задача 3: `shared` — схема, типи, правила (~30 хв)

**Файли:**
- Створити: `shared/src/schema.ts`, `shared/src/rules.ts`, `shared/src/types.ts`
- Тести: `shared/src/rules.test.ts`, `shared/src/schema.test.ts`

**Інтерфейси (джерело для всіх задач):**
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
countWords(text: string): number                // split за пробільними символами; "weren't" = 1
maxWords(duration: number): number               // Math.floor(duration * 2.5)
type Issue = { shot: number | null; field: string; message: string };
validateShots(shots: LlmShot[], characterIds: string[]): Issue[]
validateShotEdit(edit: { action: string; line: LlmShot['line'] }, shot: { duration: number; characters: string[] }, characterIds: string[]): Issue[]

// types.ts
type TakeStatus = 'queued' | 'generating' | 'done' | 'error';
type ShotStatus = 'not_started' | TakeStatus;
type Take = { id: string; shotId: string; shotVersion: number; status: TakeStatus; imageUrl: string | null; error: string | null; queuedAt: number; startedAt: number | null; finishedAt: number | null };
type Attempt = { n: number; errors: string[]; tokens: number | null; ms: number };
type SplitRecord = { status: 'running' | 'done' | 'failed'; attempts: Attempt[]; failure: string | null; currentAttempt: number; dialogueCheck?: 'ok' | 'skipped' }; // dialogueCheck — з рівня 1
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
Тексти помилок фіксовані: `Duration ${d} s; allowed 2–6`, `Unknown character "${id}"`, `${w} words; maximum ${max}`, `Speaker "${id}" is not in this shot's characters`.

- [ ] **Крок 1: Тести** (`rules.test.ts`):
  - `countWords("You weren't supposed")` → `3`;
  - `maxWords(6)` → `15`, `maxWords(2)` → `5`;
  - тривалість 1 і 7 дає issue з `field: 'duration'`; 2 і 6 — без issues;
  - 6 с і 15 слів — ок; 16 слів — `16 words; maximum 15`;
  - `characters: ['waiter']` → `Unknown character "waiter"`; `extras: ['waiter']` → ок;
  - `line.speaker = 'maya'`, а `characters: ['claire']` → issue про мовця;
  - `line: null` → ок.

  `schema.test.ts`: відсутній `extras` → `[]`; `duration: "4"` → помилка розбору.
- [ ] **Крок 2:** `npm test -- shared`. Очікування: FAIL (модулі відсутні).
- [ ] **Крок 3:** Реалізувати за інтерфейсами. `validateShotEdit` використовує ті самі правила слів і мовця, без дослівності (ADR-006).
- [ ] **Крок 4:** `npm test -- shared` → PASS.
- [ ] **Крок 5:** Коміт `feat(shared): shot schema and validation rules`.

### Задача 4: БД і сервіс дошки (~40 хв)

**Файли:**
- Створити: `server/src/db.ts`, `server/src/board.ts`
- Тести: `server/src/board.test.ts` (SQLite у тимчасовому файлі через `fs.mkdtemp`)

**Інтерфейси:**
- `openDb(path: string): Db`:
  - створює теку файла;
  - `CREATE TABLE IF NOT EXISTS` для `characters`, `scenes`, `shots`, `takes`;
  - сідує двох персонажів із ТЗ (`INSERT OR IGNORE`).
- Колонки `shots.title`, `shot_type`, `setting` створюємо одразу (nullable), щоб на рівні 2 не робити міграцію.
- `scenes` зберігає `split_status`, `attempts` (JSON) і `split_failure`.
- `takes.seq INTEGER PRIMARY KEY AUTOINCREMENT` — порядок FIFO.
- `Db` — набір функцій, без ORM: `createScene`, `setSplit`, `insertShots`, `listCharacters`, `getShot`, `listTakes`, `insertTake`, `setTakeStatus`, `updateShot`, `setApproval`, `close`. Кожна мутація з кількома записами — `BEGIN … COMMIT`.
- `board.ts`:
  - `shotStatus(takes: Take[]): ShotStatus` — статус останнього дубля або `not_started`;
  - `getSnapshot(db, sceneId: string | null, llmConfigured: boolean): BoardSnapshot`;
  - `editShot(db, shotId, { baseVersion, action, line }): { ok: true } | { ok: false; code: 409 | 400; message: string }`;
  - `approve(db, shotId, takeId)`: той самий тип результату.

- [ ] **Крок 1: Тести:**
  - `editShot` при `queued`-дублі → `{ ok: false, code: 409, message: 'Editing is available after generation finishes' }`, шот не змінено;
  - невідповідний `baseVersion` → 409 `Shot changed since this draft`;
  - фактична зміна → `version` +1, `approvedTakeId` = null, старий `done`-дубль має `beforeEdit: true`;
  - збереження тих самих значень → версія не змінюється;
  - `approve` дубля з `shotVersion` < `version` → 400; дубля `error` → 400; `done` актуальної версії → ок, `progress.approved` = 1;
  - апрув іншого дубля замінює попередній;
  - `db.close()` → `openDb` на тому ж файлі → знімок той самий.
- [ ] **Крок 2:** `npm test -- server` → FAIL.
- [ ] **Крок 3:** Реалізувати. Перевірки активного дубля й версії — у тій самій транзакції, що й `UPDATE`.
- [ ] **Крок 4:** `npm test -- server` → PASS.
- [ ] **Крок 5:** Коміт `feat(server): sqlite store and board service`.

### Задача 5: LLM-клієнт Gemini і цикл розбиття 1+2 (~50 хв)

**Файли:**
- Створити: `server/src/llm/gemini.ts`, `server/src/llm/prompt.ts`, `server/src/split.ts`
- Тести: `server/src/llm/gemini.test.ts`, `server/src/split.test.ts`

**Інтерфейси:**
```ts
type LlmMessage = { role: 'user' | 'model'; text: string };
type LlmReply = { text: string; tokens: number | null };
type LlmClient = (system: string, messages: LlmMessage[]) => Promise<LlmReply>;
class LlmCallError extends Error { reason: 'timeout' | 'network' | 'http' }   // message — причина як є, без ключа
createGeminiClient(opts: { apiKey: string; model: string; timeoutMs?: number; fetch?: typeof fetch }): LlmClient

splitScene(
  deps: { llm: LlmClient; now: () => number },
  input: { sceneText: string; characters: { id: string; name: string; look: string; outfit: string }[] },
  onAttempt: (attempts: Attempt[], current: number) => void,
): Promise<{ ok: true; shots: LlmShot[]; attempts: Attempt[] } | { ok: false; attempts: Attempt[]; failure: string }>
```
- Gemini REST:
  - `POST https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, заголовок `x-goog-api-key`;
  - `generationConfig.responseMimeType = 'application/json'`, схема — `z.toJSONSchema(LlmResponseSchema)`;
  - токени — `usageMetadata.totalTokenCount`;
  - таймаут 30 000 мс через `AbortController`.

  Точну назву поля схеми (`responseJsonSchema` чи `responseSchema`) перевірити в актуальній документації під час smoke.
- `prompt.ts`: системна інструкція з правилами ТЗ і бюджетом слів (`floor(duration × 2.5)`); персонажі передаються JSON-ом; репліки не скорочувати, а ділити між шотами; масовку класти в `extras`. Повідомлення виправлення містить помилки списком і вимогу «return the full corrected list».
- Цикл (ADR-014):
  1. Максимум 3 виклики.
  2. Кожна відповідь проходить `JSON.parse` → `LlmResponseSchema` → `validateShots`. Збій на будь-якому з етапів — це спроба з `errors`, яка йде назад у розмову.
  3. `LlmCallError` одразу дає `{ ok: false, failure: 'LLM call failed: <reason>' }`. Такий збій записується в `attempts` зі своєю помилкою, але не рахується як спроба виправлення й не повторюється.

- [ ] **Крок 1: Тести** `split.test.ts`, з фейковим `LlmClient`, що повертає задані відповіді по черзі:
  - валідна з першого виклику → `ok`, `attempts.length === 1`, `tokens` збережено;
  - невалідна (7 с) → валідна → `ok`, 2 спроби; друге повідомлення містить `Duration 7 s; allowed 2–6`; у розмові є відповідь моделі (`role: 'model'`);
  - тричі невалідна → `ok: false`, `attempts.length === 3`, у `errors` останньої — конкретні issues, 4-го виклику немає;
  - не-JSON (`"Sure! Here are…"`) → спроба з помилкою форми, цикл продовжується;
  - `LlmCallError('timeout')` на 1-му виклику → `ok: false`, `failure` містить `timeout`, викликів рівно 1.

  `gemini.test.ts` (фейковий `fetch`):
  - URL містить модель;
  - тіло містить `responseMimeType`;
  - ключ передається лише в заголовку;
  - `fetch`, що ніколи не завершується, при `timeoutMs: 10` дає `LlmCallError` з `reason: 'timeout'`;
  - HTTP 429 дає `reason: 'http'` з текстом статусу.
- [ ] **Крок 2:** `npm test -- server` → FAIL.
- [ ] **Крок 3:** Реалізувати.
- [ ] **Крок 4:** `npm test -- server` → PASS.
- [ ] **Крок 5:** Коміт `feat(server): gemini client and 1+2 correction loop`.

### Задача 6: Симулятор, пул на 3 слоти, відновлення (~40 хв)

**Файли:**
- Створити: `server/src/generation/simulator.ts`, `server/src/generation/pool.ts`, `server/src/generation/recovery.ts`
- Тести: `server/src/generation/pool.test.ts`, `server/src/generation/recovery.test.ts`

**Інтерфейси:**
```ts
type Decide = (take: Take) => { ms: number; fail: boolean };
defaultDecide(random: () => number): Decide          // ms = 5000 + random()*15000; fail = random() < 0.2
simulateTake(take: Take, deps: { decide: Decide; sleep: (ms: number) => Promise<void> }): Promise<string>
  // успіх → `https://picsum.photos/seed/${take.id}/360/640`; fail → throw new Error('Generation failed')
createPool(opts: { limit: number; run: (takeId: string) => Promise<void> }): { enqueue(takeId: string): void; active(): number }
startGeneration(db: Db, deps: { decide: Decide; sleep: ... }): { enqueue(takeId: string): void }
  // run: setTakeStatus generating → simulateTake → done(url) | error(message); помилка одного не зупиняє пул
recover(db: Db, pool): void
  // generating → error 'Interrupted by server restart'; queued → pool.enqueue у порядку seq
```

- [ ] **Крок 1: Тести:**
  - 9 завдань із ручними deferred-`sleep` → `active()` ніколи не перевищує 3; старт іде в порядку `enqueue`; після завершення одного одразу стартує 4-те;
  - одне завдання кидає помилку → решта 8 завершуються;
  - `defaultDecide(() => 0)` → `{ ms: 5000, fail: true }`; `defaultDecide(() => 0.5)` → `{ ms: 12500, fail: false }`;
  - URL успіху відповідає `/^https:\/\/picsum\.photos\/seed\/[\w-]+\/360\/640$/`;
  - `recover`: БД з `generating` і двома `queued` (seq 5, 3) → перший стає `error` з текстом `Interrupted by server restart`, а `enqueue` викликається для seq 3, потім 5.
- [ ] **Крок 2:** `npm test -- server` → FAIL.
- [ ] **Крок 3:** Реалізувати.
- [ ] **Крок 4:** `npm test -- server` → PASS.
- [ ] **Крок 5:** Коміт `feat(server): simulated generation, 3-slot fifo pool, restart recovery`.

### Задача 7: HTTP API, тестовий режим, старт сервера (~45 хв)

**Файли:**
- Створити: `server/src/app.ts`, `server/src/test-mode.ts`
- Змінити: `server/src/index.ts`
- Тести: `server/src/app.test.ts` (`fastify.inject`, тимчасовий файл SQLite)

**Інтерфейси:**
- `buildApp(deps: { db: Db; llm: LlmClient | null; generation: { enqueue(id: string): void } }): FastifyInstance`
- Маршрути:
  - `GET /api/board?scene=<id>` → `BoardSnapshot`. Без `scene` повертає останню сцену. Ключа LLM у відповіді немає.
  - `POST /api/scenes { text }`:
    - `llm` = null → 503 `{ code: 'NO_API_KEY', message: 'Add GEMINI_API_KEY to .env and restart the server' }`;
    - інакше створює сцену, запускає `splitScene` у фоні й одразу відповідає 202 `{ sceneId }`;
    - `onAttempt` пише прогрес у сцену.
  - `POST /api/scenes/:id/split` — «Try again» для впалого розбиття, той самий 202.
  - `POST /api/generate { shotIds: string[], mode: 'all' | 'one' }`:
    - `all` ставить у чергу лише шоти без дублів;
    - `one` додає дубль кожному з переданих шотів;
    - шоти з активним дублем пропускаються;
    - відповідь `{ enqueued: number }`.
  - `PATCH /api/shots/:id { baseVersion, action, line }` → `editShot`; 409 або 400 з `{ message }`.
  - `POST /api/shots/:id/approve { takeId }` → `approve`.
- `index.ts`:
  1. `loadEnvFile`;
  2. `openDb(DB_PATH)`;
  3. незавершені розбиття: `running` → `failed` з `Interrupted by server restart`;
  4. `startGeneration` + `recover`;
  5. `listen(PORT)`.
- Тестовий режим: `STUDIO_TEST_MODE=e2e` → `llm` = фейк із 9 фіксованими валідними шотами; `decide` = 50–200 мс; падає перший дубль шотів з `n` 2 і 5.

- [ ] **Крок 1: Тести:**
  - `POST /api/scenes` з фейковим LLM → 202; знімок показує `split.status`: `running` → `done` і 9 шотів зі статусом `not_started`;
  - `llm: null` → 503 з `NO_API_KEY`; у тілі немає рядка ключа;
  - `POST /api/generate { mode: 'all' }` двічі → у сумі 9 дублів, другий виклик дає `enqueued: 0`;
  - `PATCH` шота з `queued`-дублем → 409;
  - `approve` старого дубля → 400;
  - перезапуск: `app.close()` → `buildApp` на тому ж файлі → `GET /api/board` віддає ті самі шоти, дублі й апруви.
- [ ] **Крок 2:** `npm test -- server` → FAIL.
- [ ] **Крок 3:** Реалізувати.
- [ ] **Крок 4:** `npm test` → PASS усі.
- [ ] **Крок 5:** Коміт `feat(server): http api, e2e test mode, startup recovery`.

### Задача 8: Клієнт — опитування, порожній стан, стани розбиття (~45 хв)

**Файли:**
- Створити: `client/src/api.ts`, `client/src/useBoard.ts`, `client/src/App.tsx`, `client/src/components/SceneInput.tsx`, `client/src/components/SplitStatus.tsx`, `client/src/components/ConnectionBanner.tsx`
- Створити: `shared/src/format.ts`; тест `shared/src/format.test.ts`

**Інтерфейси:**
- `useBoard(sceneId: string | null): { board: BoardSnapshot | null; offline: boolean; refresh(): Promise<void> }`:
  - опитування кожні 1500 мс;
  - `refresh()` одразу після кожної команди;
  - після невдалого запиту `offline = true`, опитування продовжується.
- `formatAttemptSummary(attempts: Attempt[]): string`:
  - `Split on attempt 1 of 3 · 812 tokens`;
  - `Split on attempt 2 of 3 · 3 issues fixed · 1630 tokens`.
- Тексти інтерфейсу:
  - поле `Scene text`, кнопки `Use example` і `Split into shots`;
  - під час розбиття: `AI is correcting the response · attempt N of 3`;
  - невдале розбиття: `Validation failed · attempt 3 of 3` зі списком issues по шотах, текст сцени й `Try again`;
  - збій виклику: `LLM call failed: <reason>` + `Try again`;
  - немає ключа (`llmConfigured: false`): пояснення, що прописати в `.env`;
  - офлайн: банер `No connection to the server, retrying…` з фіксованим місцем, без кнопки.

- [ ] **Крок 1: Тест** `format.test.ts` з двома рядками вище (суми токенів і `issues fixed` = сума `errors` попередніх спроб).
- [ ] **Крок 2:** `npm test -- shared` → FAIL; реалізувати; → PASS.
- [ ] **Крок 3:** Реалізувати компоненти. `ThemeProvider` з `createTheme({ palette: { mode: 'dark' } })` + `CssBaseline`.
- [ ] **Крок 4:** Перевірити вручну з `npm run dev`, з ключем і без нього: порожній стан → розбиття → підсумок спроб; без ключа — пояснення; сторінка не стрибає.
- [ ] **Крок 5:** Коміт `feat(client): polling board, empty state, split states`.

### Задача 9: Клієнт — робочий простір дошки (~60 хв)

**Файли:**
- Створити: `client/src/components/BoardHeader.tsx`, `ShotList.tsx`, `ShotPanel.tsx`, `TakeStrip.tsx`, `ShotEditor.tsx`

**Інтерфейси:**
- Компонування за `21-dark.html` (`docs/design-review.md`):
  - зліва список шотів;
  - по центру прев'ю 9:16 у фіксованому слоті зі смугою дублів;
  - справа деталі й редагування.
- Шапка:
  - `${approved} of ${total} shots approved`;
  - лічильники `generating · queued · failed`;
  - кнопка `Generate all (N)`, де N — шоти без дублів.
- Рядок списку — роль `listitem`, у ньому `Shot n` і статус. Підписи статусів: `Not started`, `Queued`, `Generating · 00:12` (секунди від `startedAt`), `Done`, `Failed`, плюс окрема позначка `Approved`.
- Панель:
  - кнопки `Generate new take`, `Approve`;
  - дубль `error` показує `Generation failed — generate a new take`;
  - дубль старої версії має позначку `Before edit`, а `Approve` для нього вимкнено.
- Редактор:
  - поля `Action`, `Line`;
  - помилки з `validateShotEdit` під полем (`18 words; maximum 15`);
  - при активному дублі поля лише для читання з підказкою `Editing is available after generation finishes`;
  - 409 від сервера показується текстом поруч.
- Обраний шот зберігається в стані. Фонові оновлення не змінюють вибір і не забирають фокус.

- [ ] **Крок 1:** Реалізувати компоненти.
- [ ] **Крок 2:** Запустити `npm run test:e2e`. Очікування: тест доходить до кінця або падає лише на тестовому режимі; причину виправити.
- [ ] **Крок 3:** Коміт `feat(client): board workspace with takes, approve, edit lock`.

### Задача 10: E2E Green і закриття рівня 0 (~15 хв)

- [ ] **Крок 1:** `npm test && npm run test:e2e` → усе PASS. Зафіксувати Red → Green у нотатках для AGENT_LOG.
- [ ] **Крок 2:** Коміт `test: e2e acceptance passes`.

## Документи — резерв, не скорочується (~1 год)

### Задача 11: smoke:llm, README, перевірка чистого встановлення

**Файли:**
- Створити: `server/scripts/smoke-llm.ts`, `README.md`

**Інтерфейси:**
- `smoke:llm`: сцена з ТЗ, 5 прогонів поспіль через реальний `createGeminiClient` + `splitScene`. Таблиця в stdout: прогін, ок/невдача, спроба успіху, помилки за правилами, токени, мс. Без ключа — зрозуміле повідомлення і код виходу 1.
- README (асистент пише лише технічні розділи):
  - вимоги (Node ≥ 22.13, рекомендовано 24);
  - запуск (`cp .env.example .env`, ключ, `npm install && npm run dev`);
  - тести (`npm test`, `npm run test:e2e` + `npx playwright install chromium`, `npm run smoke:llm`);
  - коротко архітектура;
  - результати smoke;
  - «Not implemented» з посиланнями на ADR.

- [ ] **Крок 1:** Написати скрипт; запустити `npm run smoke:llm` з ключем. Перевірити назву поля схеми Gemini і ліміти в AI Studio.
- [ ] **Крок 2:** Написати технічні розділи README.
- [ ] **Крок 3:** Перевірити чисте встановлення: `git clone` у тимчасову теку → `npm install && npm run dev` без помилок. На Node 20 (`npx -p node@20` або nvm) `npm install` має падати з `EBADENGINE`.
- [ ] **Крок 4 (користувачка):** розділ «Рішення і компроміси» (без AI) і впорядкування `AGENT_LOG.md`.
- [ ] **Крок 5 (користувачка):** Loom 1–2 хв за сценарієм E2E (ADR-022).
- [ ] **Крок 6:** Коміт `docs: readme, smoke script`.

---

## ✂ Межа відсікання (~8 год загалом)

Нижче — лише за наявності часу, у цьому порядку. Кожна фіча або доходить до кінця з тестами, або не починається. Кожну зроблену одразу додаємо в README.

## Рівень 1 (~40 хв)

### Задача 12: Перевірка дослівності діалогу (ADR-017)

**Файли:**
- Створити: `shared/src/dialogue.ts`; тест `shared/src/dialogue.test.ts`
- Змінити: `server/src/split.ts`, `server/src/app.ts`

**Інтерфейси:**
- `parseDialogue(sceneText: string): { speaker: string; text: string }[]`:
  - абзаци розділені порожніми рядками;
  - регулярний вираз `^([A-Z][A-Z .'-]*):\s`;
  - рядки в абзаці склеюються;
  - мовець — у нижньому регістрі.
- `compareDialogue(expected, shots: LlmShot[]): Issue | null`:
  - порівнюються пари `(speaker, word)` після нормалізації;
  - помилка: `Dialogue differs from the scene starting at word N (speaker): expected "…", got "…"`.
- `POST /api/scenes`:
  - мовець, якого немає в базі, дає 400 ще до виклику LLM;
  - якщо реплік не знайдено, у `SplitRecord` записується `dialogueCheck: 'skipped'`, і UI показує `No NAME: line dialogue found — dialogue check skipped`.

- [ ] **Крок 1: Тести:**
  - сцена з ТЗ → рівно 3 репліки: `claire`, `maya`, `claire`; перша має 46 слів;
  - `LATER.` і `A WAITER sets down…` — не репліки;
  - скорочена репліка → issue з номером слова;
  - переставлені репліки → issue;
  - слова передані іншому мовцю → issue;
  - лапки й апострофи «’» та «'» вважаються однаковими.
- [ ] **Крок 2:** Red → реалізувати → Green; додати правило в `splitScene` (помилка дає спробу виправлення).
- [ ] **Крок 3:** Коміт `feat: verbatim dialogue check`.

### Задача 13: Мініатюри в рядках і «Retry failed (N)»

**Файли:**
- Змінити: `server/src/app.ts` (`mode: 'retry'` — лише шоти, чий останній дубль `error`), `client/src/components/ShotList.tsx`, `BoardHeader.tsx`
- Тест: `server/src/app.test.ts`

**Інтерфейси:**
- Мініатюра — фіксований слот 9:16: апрувнутий дубль → останній готовий → заглушка зі статусом.
- Кнопка в шапці — `Retry failed (N)`.

- [ ] **Крок 1:** Тест: `mode: 'retry'` для 3 шотів (впалий, done, not_started) → `enqueued: 1`. Red → Green.
- [ ] **Крок 2:** UI. Перевірити `npm run test:e2e`.
- [ ] **Крок 3:** Коміт `feat: row thumbnails, retry failed`.

## Рівень 2 (~1 год)

### Задача 14: Поля `title`, `shot_type`, `setting`

- Змінити: `ShotSchema` — `title: z.string().optional().catch(undefined)`, `shot_type: z.enum(['wide','medium','close_up','insert']).optional().catch(undefined)`, `setting` — так само як `title`. Також змінити `prompt.ts` (оновлювати `setting` після `LATER`), `db.ts` / `insertShots`, `ShotList` / `ShotPanel`. Якщо `title` немає, показуємо перші 4 слова `action`.
- [ ] Тест: `shot_type: 'drone'` → поле відкинуто, issues немає, повтору немає. Red → Green.
- [ ] Коміт `feat: optional title, shot type, setting`.

### Задача 15: Чернетки в localStorage (ADR-004)

**Файли:**
- Створити: `client/src/drafts.ts`; тест `client/src/drafts.test.tsx` (RTL)
- Змінити: `SceneInput`, `ShotEditor`, `BoardHeader`

**Інтерфейси:**
- Ключі: `draft:new-scene` (текст) і `draft:shot:<shotId>` → `{ baseVersion, action, line, setting }`.
- Чернетка існує лише за фактичної різниці. Очищається після успішного збереження, `Cancel` або успішного розбиття. Після помилки лишається.
- 409 → текст `Shot changed since this draft` і кнопка `Discard draft`.
- Масові дії не надсилають шоти з чернетками й показують підказку `N shot(s) with unsaved changes skipped`. `Generate new take` для такого шота вимкнена з підказкою `Save or discard changes first`.
- `// ponytail:` коментар про відсутність автоочищення (межа ~5 МБ).

- [ ] **Тести (3):**
  - чернетка відновлюється після повторного монтування;
  - очищається після успішного збереження;
  - лишається після 409 і після мережевої помилки.

  Red → Green.
- [ ] Коміт `feat(client): local drafts`.

### Задача 16: Перемикач сцен (ADR-010)

- Діалог MUI `Scenes`:
  - список із назвою (перший рядок сцени або `Untitled scene · <date>`) і `N shots · M approved`;
  - кнопка `New scene`;
  - поточна сцена в `?scene=<id>`.
- [ ] Тест `app.test.ts`: дві сцени → `GET /api/board?scene=<id1>` повертає шоти лише першої, `scenes.length === 2`. Red → Green.
- [ ] Коміт `feat: scene switcher`.

## Рівень 3 (~35 хв)

### Задача 17: Промпт картинки і «Remove approval»

- `shared/src/prompt.ts`: `buildImagePrompt(shot: Shot, characters: Character[]): string` — план, місце, дія, зовнішність і одяг персонажів із бази. Згорнутий блок `Image prompt` у панелі показує промпт актуальної версії.
- `DELETE /api/shots/:id/approve` — знімає апрув.
- [ ] Тести:
  - промпт для шота з `claire` містить `short ash-blonde bob` і `grey suit, white shirt`;
  - `DELETE` → `approvedTakeId` = null, прогрес −1.

  Red → Green.
- [ ] Коміт `feat: image prompt preview, remove approval`.

---

## Здача (користувачка; асистент лише готує чернетки й чекліст)

- [ ] Створити приватний репозиторій на особистому акаунті й зробити push — лише після явної згоди, з перевіркою ідентичності (ADR-024).
- [ ] Перед здачею:
  - перевірити історію: немає `.env` і ключів (`git log -p | grep -i api_key`);
  - зробити репозиторій публічним;
  - відкрити посилання в інкогніто.
- [ ] Асистент готує чернетку повідомлення (ADR-023): посилання, команда запуску, незроблене, рядок smoke, витрачений час. Надсилає користувачка.
