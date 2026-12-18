# Architecture Decision Records — Mini Storyboard Studio

Кожне погоджене рішення — окремий ADR (MADR, мінімальний). Статуси: `Proposed`, `Accepted` (після цього рішення не редагується — замість нього пишеться новий ADR), `Superseded by ADR-NNN`, `Deprecated`.

## Індекс

| ID | Назва | Статус | Дата |
|---|---|---|---|
| [001](001-material-ui.md) | Material UI як бібліотека компонентів (у попередній сесії; виправити назву пакета на `@mui/material`; щодо теми частково замінено ADR-009) | Accepted | — |
| [002](002-polling-instead-of-sse.md) | Оновлювати дошку опитуванням, а не через SSE | Accepted | 2026-12-17 |
| [003](003-lock-shot-editing-during-generation.md) | Блокувати редагування шота, поки в нього є активний дубль | Accepted | 2026-12-17 |
| [004](004-drafts-in-localstorage.md) | Зберігати незбережені чернетки в localStorage і не пускати їх у генерацію | Accepted | 2026-12-17 |
| [005](005-test-strategy.md) | Vitest для логіки, React Testing Library для чернеток і один E2E на Playwright | Accepted | 2026-12-17 |
| [006](006-llm-shot-contract.md) | Контракт шота від LLM: правила ТЗ, необов'язкові поля, перевірка діалогу по порядку | Accepted | 2026-12-17 |
| [007](007-llm-errors-minimum.md) | Мінімальна обробка помилок LLM — без автоповторів та історії спроб | Accepted; частково Superseded by 019 | 2026-12-17 |
| [008](008-list-and-panel-layout.md) | Список шотів з мініатюрами + панель обраного шота замість сітки карток | Accepted | 2026-12-17 |
| [009](009-dark-theme-only.md) | Лише стандартна темна тема MUI, без перемикача | Accepted | 2026-12-17 |
| [010](010-minimal-scene-switcher.md) | Мінімальний перемикач сцен замість каталогу | Accepted | 2026-12-17 |
| [011](011-sqlite-via-node-sqlite.md) | SQLite через вбудований `node:sqlite` за одним модулем `db.ts` | Accepted | 2026-12-17 |
| [012](012-fastify-npm-workspaces.md) | Fastify і npm workspaces `client` / `server` / `shared` | Accepted | 2026-12-17 |
| [013](013-gemini-first-provider.md) | Gemini як перший провайдер LLM, застосунок працює й без ключа | Accepted | 2026-12-17 |
| [014](014-llm-correction-loop.md) | Цикл виправлень «1 + 2» з повним списком у продовженні розмови | Accepted | 2026-12-17 |
| [015](015-generation-pool-and-recovery.md) | FIFO-пул на три слоти з відновленням черги з БД | Accepted | 2026-12-17 |
| [016](016-shot-takes-versions-approval.md) | Модель «шот → дублі з версією», статус з останнього дубля, апрув лише актуальної версії | Accepted; частково Superseded by 027, 031 | 2026-12-17 |
| [017](017-scene-format-dialogue-check.md) | Перевірка дослівності діалогу лише для формату `NAME: текст` (уточнює 006) | Accepted; частково Superseded by 028 | 2026-12-17 |
| [018](018-llm-call-parameters.md) | Параметри виклику LLM: `fetch` без SDK, JSON-схема із Zod, стандартна температура, таймаут 30 с (уточнює 013) | Accepted | 2026-12-17 |
| [019](019-attempt-summary-with-tokens.md) | Підсумок спроб розбиття з токенами — і при успіху, і при невдачі (частково замінює 007) | Accepted | 2026-12-17 |
| [020](020-implementation-tiers-and-cutoff.md) | Реалізація шарами з межею відсікання ~8 год і переліком незробленого в README | Accepted | 2026-12-17 |
| [021](021-agent-log-running-notes.md) | Вести AGENT_LOG нотатками по ходу роботи, з нагадуваннями асистента | Accepted | 2026-12-17 |
| [022](022-short-loom-from-docs-reserve.md) | Короткий Loom (1–2 хв) за сценарієм E2E, з резерву документів | Accepted | 2026-12-17 |
| [023](023-short-submission-message.md) | Коротке повідомлення контакту при здачі, подробиці — у README | Accepted | 2026-12-17 |
| [024](024-private-repo-public-at-submission.md) | Приватний репозиторій на `anastasiia-bilska` під час роботи, публічний при здачі | Accepted | 2026-12-17 |
| [025](025-npm-engine-strict.md) | `.npmrc` з `engine-strict=true` — зупиняти встановлення на старому Node (уточнює 011) | Accepted | 2026-12-17 |
| [026](026-frontend-fsd-lite.md) | Фронтенд за Feature-Sliced Design без шарів `pages` і `processes` | Accepted | 2026-12-18 |
| [027](027-status-from-current-version-takes.md) | Статус шота й «Generate all» рахуються лише за дублями поточної версії (частково замінює 016) | Accepted | 2026-12-18 |
| [028](028-unknown-speaker-warning.md) | Невідомий мовець — попередження з пропуском перевірки дослівності, а не 400 (частково замінює 017) | Accepted | 2026-12-18 |
| [029](029-shot-reorder.md) | Порядок шотів змінюється в режимі перестановки списку (`PUT /api/scenes/:id/order`) | Accepted | 2026-12-18 |
| [030](030-scene-preview.md) | Scene preview — покадровий перегляд сцени за тривалістю шотів | Accepted | 2026-12-18 |
| [031](031-approve-takes-before-edit.md) | Дубль до правки можна апрувнути; він показує свій текст (частково замінює 016) | Accepted | 2026-12-18 |
| [032](032-toasts-bottom-right.md) | Сповіщення — у правому нижньому куті; Activity — новини відкритої сцени | Accepted | 2026-12-18 |

ADR 012–016 записано за підсумком рішень попередніх сесій. Звірити з переліком у `docs/backlog.md` попередньої сесії: якщо там інші номери або рішення, яких тут немає, — узгодити.
