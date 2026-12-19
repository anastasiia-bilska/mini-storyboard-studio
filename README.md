<div align="center">

# 🎬 Mini Storyboard Studio

**Paste a scene. Let an LLM split it into shots. Generate takes, fix what is wrong, approve one take per shot.**

![Node](https://img.shields.io/badge/node-%E2%89%A5%2022.13-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-Material%20UI-61DAFB?logo=react&logoColor=black)
![Fastify](https://img.shields.io/badge/Fastify-API-000000?logo=fastify&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-node%3Asqlite-003B57?logo=sqlite&logoColor=white)
![Gemini](https://img.shields.io/badge/LLM-Gemini-8E75B2?logo=googlegemini&logoColor=white)

[Quick start](#-quick-start) · [Features](#-features) · [Architecture](#-architecture) · [API](#-api) · [Tests](#-tests) · [Decisions](docs/adr/README.md)

</div>

<p align="center">
  <img src="docs/img/board.png" alt="Scene board: shot list, selected take, shot details" width="900">
</p>

---

## 🧭 Рішення і компроміси

1. Як сторінка дізнається, що на сервері щось змінилось

Було два варіанти: SSE або Polling. Вибрали Polling, бо кожна відповідь це вся картина, а не статус генерації. Тому не може бути ситуації, коли від статусу залежить робота чи зміст показу. + Перепідключення це просто наступний запит, якщо мережа зникла на 10 секунд, то коли вона повернулась, наступний запит все показує. Окремої логіки відновлення не треба. До того ж дубль генерується від 5 до 20 секунд, 1–2 с пізніше не надто помітні в рамках нашого кейсу. 

2. Керування чергою генерації

Черга й статуси живуть в SQLite, а не лише в пам'яті. Бо якщо сервер перезапуститься, пам'ять зникне, а база ні. Але якщо серверів стане кілька або з'являться реальні ліміти провайдера генерації, тоді потрібна надійна черга з глобальним лімітом.

3. Блокування редагування шоту, поки в нього активний дубль

Альтернативою було редагування зі скасуванням дублів, але тоді потрібні статус cancelled, ігнорування запізнілих результатів і попередження. СТворює надто багато корнер кейсів.  Для першої ітерації обрали заборону правок поки в шота є дублю зі статусами queued або generating. Якщо чекати стане занадто довго (реальна генерація буде тривати хвилини, чи вона стане надто дорогою) і знадобиться "скасувати чергу" й таких випадків буде багато. Тоді додати скасування лише queued, не чіпаючи ті, що вже generating.

4. Шо робить застосунок, коли LLM повернула список шотів із помилками

Модель розбиває сцену на шоти, але може помилитись. Код сам перевіряє відповідь (максимум 2 спроби). Якщо і після цього погано, треба показати користувачу що не так. Сервер перевіряє: форму JSON (схема Zod) і правила (тривалість, персонажі, довжина репліки, діалог). Якщо помилки, модель отримує повідомлення з конкретними помилками. Це продовження тієї самої розмови, тобто модель бачить і свою попередню відповідь, і помилки. Модель повертає увесь список заново, уже виправлений.Після третьої невдачі шоти на дошку не потрапляють, і користувач бачить картку з помилками останньої спроби, текстом сцени й кнопкою "Try again". Було три варіанти: новий запит з нуля зі списком помилок, продовження розмови, модель повертає лише виправлені шоти, Продовження розмови, модель повертає повний список. 
Ціна: вхідні токени ростуть з кожною спробою, а модель може зламати шоти, які були правильні. Таким чином модель бачить свої помилки, а злиття не потрібне: просто беремо новий список. При цьому збій самого виклику (мережа, таймаут) не вважається спробою виправлення й не повторюється автоматично

5. Користувач бачить після розбиття сцени скільки спроб знадобилось моделі і скільки це коштувало. 

У майбутньому це заощадить токени. Над розбитою сценою з'явився компактний рядок Split on attemp, де можна детальніше переглянути як відбувалась генерація, де були проблеми.

6. Перевірка, що модель при розбитті на шоти нічого не вигадала і не скоротила в репліках.

Завдання каже, що репліка має вміщатись у шот. Для довгих реплік модель може піти найлегшим шляхом скорочення репліки, щоб влізла. Але це псує сценарій. Тому вирішила репліки не скорочувати, а ділити між шотами, а код перевіряє, що діалог зберігся.

7. Що робити, коли в сцені є рядок виду ІМ'Я: текст, а такого імені немає серед персонажів у базі

Парсер шукає в сцені рядки з великою літерою, двокрапкою і текстом. Але такий рядок буває не лише в репліках. Парсер не може відрізнити WAITER: від LATER THAT NIGHT:. Для людини це очевидно, але для коду це однакові рядки. Щоб не блокувати переходи на кшталт FADE IN: чи CUT TO:, парсер мав список винятків. Але список ніколи не буде повним. Рев'ю це знайшло. Замість 400 тепер попередження. Коли список персонажів стане редагованим. Тоді примітка могла б пропонувати додати персонажа і розбити сцену ще раз.

8. Чим зберігати дані (шоти, дублі, черга), щоб проєкт стартував без проблем на будь-якій машині.

Дані можна тримати в JSON-файлі або в SQLite. Але є жорстка умова, що npm install && npm run dev має стартувати без помилок на чистій машині (її перевірятиме людина зі свого комп'ютера). node:sqlite обрали, бо це єдиний відомий мені варіант SQLite, де npm install ніяк не може впасти. Якщо API node:sqlite зміниться чи виникнуть проблеми, які db.ts не втримає, тоді better-sqlite3. А якщо знадобиться кілька процесів чи серверів, то Postgres.

9. Тільки темна тема · ADR-009

Одна тема це одна візуальна перевірка, а на темному фоні кадри 9:16 читаються краще. Світлої теми й перемикача немає, мобільного layout теж (design review).

## ✨ How it works

```mermaid
flowchart LR
    A["📝 Paste a scene"] --> B["🤖 Gemini splits it into shots"]
    B --> C["✅ Validated, with up to 2 corrections"]
    C --> D["🖼️ Generate takes (3 at a time)"]
    D --> E["✏️ Edit, retry failed"]
    E --> F["👍 Approve one take per shot"]
    F --> G["🎞️ Preview and download video"]
```

1. **Split.** Gemini turns the scene text into shots. The answer is validated against the assignment's rules. If it is wrong, the model gets the full list of problems and tries again (1 call + up to 2 corrections).
2. **Generate.** Image generation is **simulated** as the assignment describes: 5–20 s per take, about one in five fails, at most three run at once, the rest wait in a queue. Frames are placeholders from `picsum.photos`, so they need internet access.
3. **Review.** Edit the shots that are wrong, retry the failed takes, approve one take per shot.
4. **Preview.** Play the scene frame by frame and download it as a video.

## 🚀 Quick start

**You need**

- Node.js **22.13 or newer** (24 recommended, see `.nvmrc`). Older Node stops `npm install` (`engine-strict`).
- A Gemini API key for the real split. Without it the app starts, explains what is missing and disables splitting.

```bash
cp .env.example .env     # then put your key after GEMINI_API_KEY=
npm install
npm run dev
```

| What     | Where                                                                |
| -------- | -------------------------------------------------------------------- |
| App      | http://localhost:5173 (Vite, proxies `/api` to the server)           |
| API      | http://localhost:3001                                                |
| Database | SQLite file `data/studio.db`, created on first start. Delete it to start from an empty board. |

`.env` and `data/` are git-ignored. The key stays on the server and never reaches the browser.

<details>
<summary><b>⚙️ Environment variables</b></summary>

<br>

| Variable         | Default                 | Meaning                   |
| ---------------- | ----------------------- | ------------------------- |
| `GEMINI_API_KEY` | —                       | key from Google AI Studio |
| `GEMINI_MODEL`   | `gemini-3.5-flash-lite` | model used for the split  |
| `DB_PATH`        | `data/studio.db`        | SQLite file               |
| `PORT`           | `3001`                  | API server port           |
| `CLIENT_PORT`    | `5173`                  | Vite port                 |

</details>

## 🧩 Features

| Feature                | What it does                                                                                                                                                                                  | Decision                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 🔪 **Split**           | Scene text becomes validated shots. For the `NAME: text` dialogue format the lines must also match the scene word for word, in order and per speaker.                                         | [ADR-017](docs/adr/017-scene-format-dialogue-check.md)                                    |
| 🎞️ **Shot list**       | Every row has a 9:16 thumbnail: the approved take, else the latest finished one, else a placeholder tinted by status.                                                                         | [ADR-008](docs/adr/008-list-and-panel-layout.md)                                          |
| ⚡ **Bulk actions**    | `Generate all (N)` for shots without a take of their current version, `Retry failed (N)` for shots whose current take failed. A shot edited after a failed take counts for the first button. | [ADR-027](docs/adr/027-status-from-current-version-takes.md)                              |
| 🏷️ **Shot fields**     | Optional `title`, `shot_type` (`wide`, `medium`, `close_up`, `insert`) and `setting` from the model. A wrong value is dropped silently and never costs a correction attempt.                  | [ADR-006](docs/adr/006-llm-shot-contract.md)                                              |
| 💾 **Drafts**          | Scene text and unsaved shot edits survive a reload (`localStorage`).                                                                                                                          | [ADR-004](docs/adr/004-drafts-in-localstorage.md)                                         |
| 🗂️ **Scenes**          | Switch between scenes, start a new one, rename the open one. The open scene is in the URL as `?scene=<id>`.                                                                                   | [ADR-010](docs/adr/010-minimal-scene-switcher.md)                                         |
| 🖼️ **Image prompt**    | A collapsed block in the shot panel shows what would be sent to a real image model. The simulator ignores it.                                                                                 | [ADR-006](docs/adr/006-llm-shot-contract.md)                                              |
| ✅ **Edit and approve** | Approve a finished take, remove the approval, edit a shot. A take made before an edit is marked `Before edit` and can still be approved.                                                      | [ADR-031](docs/adr/031-approve-takes-before-edit.md)                                      |
| ↕️ **Reorder**         | Drag a row or use its up and down buttons. The new order is saved at once; ids, takes and approvals stay.                                                                                     | [ADR-029](docs/adr/029-shot-reorder.md)                                                   |
| 🎬 **Scene preview**   | Plays the scene frame by frame; `Download video` records it in the browser.                                                                                                                   | [ADR-030](docs/adr/030-scene-preview.md)                                                  |
| 🔔 **News**            | Failures, the split summary and a lost connection appear as toasts in the bottom right corner and never move the board. The bell opens `Activity`.                                            | [ADR-032](docs/adr/032-toasts-bottom-right.md)                                            |

<details>
<summary><b>🔍 The details of each feature</b></summary>

<br>

**Optional shot fields.** The list shows the title (or, without one, the whole action); the panel shows the shot type and the setting. The prompt asks the model to update the setting after a time jump such as `LATER`.

**Drafts.** Keys: `draft:new-scene`, `draft:scene:<id>` (a failed scene being corrected), `draft:shot:<id>`.

- A draft exists only while it differs from the saved values.
- It is cleared by a successful save, by the server accepting the scene, `Cancel` or `Discard draft`, and kept after an error.
- If the shot changed on the server meanwhile, saving answers `Shot changed since this draft` and the draft stays until Anya discards it.
- A shot with a draft shows `Unsaved draft` in the list, its `Generate new take` is off, and `Generate all` / `Retry failed` skip it and say how many were skipped.
- Only the shot's action and line are editable, so the draft does not carry `setting`.
- Abandoned drafts are never cleaned up (about 5 000 fit in the browser's quota).

**Scenes.** The `Scenes` button opens a list of all scenes with a short title (the heading, e.g. `Rooftop restaurant`, or `Untitled scene · date`) and `N shots · M approved`, plus `New scene`. An empty scene name brings back the derived one. The generation queue is shared, so switching does not stop it. No search, paging or delete.

**Image prompt.** It shows shot type, setting, action, and the look and outfit of the characters in the frame, taken from the character list the database is seeded from. Every take keeps the action and line it was made from, so for a take made before an edit the panel and the prompt show that older text.

**Edit and approve.** A shot cannot be edited while one of its takes is queued or generating. After an edit the panel opens on an empty take for the new text, and the frame is made only when Anya presses `Generate`. Takes made before takes kept their text say so and show the current text.

**Scene preview.** Open it with `Scene preview` in the header or `Preview from here` on a shot. Each shot holds its approved or latest ready frame for its duration; a shot without one holds a placeholder. `Download video` uses `MediaRecorder` (WebM, or MP4 where WebM is missing) in real time, so it takes as long as the scene; closing the preview stops it.

**Reorder.** The icon in the shot list header turns reordering on.

</details>

## 🏗️ Architecture

npm workspaces: `shared`, `server`, `client`.

```
shared/   shot schema (Zod), validation rules, types, attempt summary text
server/   Fastify API, SQLite (node:sqlite), Gemini client, generation pool
client/   React + Material UI, dark theme only
```

```mermaid
flowchart LR
    Browser["Client<br/>React + MUI"] -- "REST + polling 1.5 s" --> API["Server<br/>Fastify"]
    API --> DB[("SQLite")]
    API --> LLM["Gemini<br/>JSON schema from Zod"]
    API --> Pool["Generation pool<br/>3 slots, FIFO"]
    Shared["shared<br/>Zod schema, rules"] -.-> Browser
    Shared -.-> API
```

### Server

- **`db.ts`** is the only module that talks to SQLite. Takes carry the shot version they were made for.
- **`split.ts`** runs the correction loop. **`llm/gemini.ts`** is one `fetch` call with a 30 s timeout and a JSON schema generated from the same Zod schema that validates the answer. A failed call (timeout, network, HTTP error) is reported as such and is not retried.
- **`generation/`** holds the three-slot FIFO pool. After a restart a split that was still running is marked failed, takes that were generating are marked failed ("Interrupted by server restart"), and queued takes resume in queue order.
- **`board.ts`** builds the whole board snapshot and applies edit and approve rules inside one transaction, so the UI lock is only a hint.
- **`stats.ts`** turns the stored splits into the `stats` and `eval:llm` summary ([ADR-033](docs/adr/033-llm-split-stats-and-eval.md)); the eval scenes and their checks are in `server/scripts/eval-cases.ts`.
- **`shared/src/dialogue.ts`** is the dialogue check, described below.

<details>
<summary><b>💬 The dialogue check</b></summary>

<br>

It finds the `NAME: text` lines of a scene and compares them with the shots' lines after normalisation (case, apostrophes and punctuation ignored). The first difference is reported as `Dialogue differs from the scene starting at word N (speaker): expected "…", got "…"` and goes back to the model like any other issue.

**Ignored**

- `(V.O.)`-style parentheticals after the name and `(quietly)`-style ones inside a line.
- Headings, transitions and captions such as `INT. X:`, `FADE IN:`, `CUT TO:`, `MOMENTS LATER:` or `SUPER:` are not speaker lines.
- Other labels with a colon (`Time: 8pm`) are plain text and do not switch the check off.

**Split without the check** (the board says which reason it was)

- The scene has no such lines.
- A known character speaks in a format the parser cannot read (`Maya: Hi.`, `CLAIRE:Sit.`).
- A speaker is not in the database (for example `WAITER:`, or a caption the parser takes for a name, such as `LATER THAT NIGHT:`). The board names that speaker ([ADR-028](docs/adr/028-unknown-speaker-warning.md)).

**Known limits**

- A speech continued in a paragraph after a blank line is not part of the line.
- A stage direction on the next line without a blank line before it is read as part of the speech (`MAYA: Then tell me.` + `She walks away.`). The model then cannot match the scene, so such a scene needs a blank line after the speech.
- Anya's manual edits are not checked against the scene.

</details>

### Client

Feature-Sliced Design without `pages` and `processes`: layers `app`, `widgets`, `features`, `entities`, `shared`. A layer imports only lower layers, each slice exposes its `index.ts`, tests sit in the slice. `client/src/shared` is a layer of the client, not the `@studio/shared` package.

The board is refreshed by polling every 1.5 s plus a refresh after each command. A failed poll shows a "No connection to the server" toast and polling goes on. An unexpected server error answers 500 with a generic message; the details go to the server log.

## 🔌 API

| Request                                | Meaning                                                    |
| -------------------------------------- | ---------------------------------------------------------- |
| `GET /api/board?scene=`                | full snapshot: scenes, shots with takes, counters          |
| `PATCH /api/scenes/:id {title}`        | rename a scene; an empty title brings back the derived one |
| `PUT /api/scenes/:id/order {shotIds}`  | new order of all the scene's shots; 400 if one is missing or repeated |
| `POST /api/scenes {text}`              | start a split, `202 {sceneId}`; `503` without a key        |
| `POST /api/scenes/:id/split`           | try a failed split again                                   |
| `POST /api/generate {shotIds, mode}`   | queue takes; `mode`: `all`, `one` or `retry`               |
| `PATCH /api/shots/:id`                 | edit action and line with `baseVersion`; 400 or 409        |
| `POST /api/shots/:id/approve {takeId}` | approve a finished take, of any shot version               |
| `DELETE /api/shots/:id/approve`        | remove the approval of the shot                            |

## 🧪 Tests

```bash
npm test                              # unit and component tests (Vitest)
npx playwright install chromium       # once, before the first E2E run
npm run test:e2e                      # the full path in a browser (Playwright); stop `npm run dev` first
npm run eval:llm                      # 6 eval scenes × 3 real LLM runs, needs a key
npm run stats                         # split analytics from the app's database, no key
npm run typecheck && npm run lint && npm run format:check
```

| Suite         | What it covers                                                                                                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Vitest**    | Three projects (`shared`, `server`, `client`). Server tests use a fake LLM and a fake clock; client tests cover polling and offline handling, split states, take and approval rules, and the editor.                                              |
| **E2E**       | Playwright follows the assignment's path: split, generate all, retry the two failures, approve all nine, reload.                                                                                                                                  |
| **`eval:llm`** | Six scenes through the real split, three runs each, and a summary of what the validator cannot check.                                                                                                                                            |
| **`stats`**   | Split analytics from the app's own database.                                                                                                                                                                                                      |

<details>
<summary><b>🔬 E2E, eval and stats in detail</b></summary>

<br>

**E2E** starts its own server and client on ports 3101 and 5273 (Vite refuses a second dev server for the same folder, so a running `npm run dev` must be stopped first) with a fresh database `data/e2e.db` and `STUDIO_TEST_MODE=e2e`. In that mode the LLM is replaced by a fixed answer with 9 valid shots, generation takes 50–200 ms, and the first take of shots 2 and 5 fails.

**`eval:llm`** runs six scenes (the assignment scene, no dialogue, a long monologue, an unknown speaker, a time jump, parentheticals) three times each through the real split. Per scene it prints how many runs succeeded, how many on the first call, and the checks the validator does not make (for example: the setting changes after `LATER`, the waiter is in `extras`, a scene without dialogue gets no lines). Then it prints the same summary as `stats`. It uses real quota, up to 54 requests, paced to ~13 a minute; it exits with code 1 only without a key ([ADR-033](docs/adr/033-llm-split-stats-and-eval.md)).

**`stats`** reads `DB_PATH` and prints one row per model and prompt version:

- success and first-pass rates of the splits the model decided, and mean attempts;
- infrastructure failures (failed call, restart) apart;
- issues by rule;
- tokens and seconds per split (p50/p95);
- the share of shots Anya edited after the split.

Every split stores its model and a hash of the prompt templates and the response schema, so a prompt change shows up as a new row. Splits from before this was stored are grouped as `before tracking`.

</details>

## 📊 LLM eval results

> Not run yet: no API key was available while writing this. Run `npm run eval:llm` and paste the tables here.

## 🚧 Not implemented

Left out for time; each item has a decision record in [`docs/adr`](docs/adr/README.md).

- The dialogue check covers only the `NAME: text` format; screenplay formats with the name on its own line (Fountain, Final Draft) are split without it.
- Not planned: mobile layout and light theme ([design review](docs/design-review.md)).
