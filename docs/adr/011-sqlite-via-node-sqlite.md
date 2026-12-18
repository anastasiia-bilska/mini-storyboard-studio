---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-011: SQLite through the built-in `node:sqlite`, behind a single `db.ts` module

## Context and Problem Statement

The assignment allows a JSON file or SQLite and strictly requires that `npm install && npm run dev` starts without errors on a clean machine. SQLite was chosen earlier (transactions for the shot edit and approval reset, queue recovery after a restart); the driver was left open. The priority is install stability, not library maturity. Verified: on Node 24.21 (macOS) `node:sqlite` works without flags and without warnings, SQLite 3.53.4.

## Decision Drivers

- Zero risk of `npm install` failing (no native modules and no compilation).
- A synchronous API and transactions.
- The ability to swap the driver without rewriting the app.

## Considered Options

1. **`better-sqlite3`** — the most mature driver; a native module with prebuilt binaries for common LTS versions, but without a prebuilt binary it needs Python and C++.
2. **`node:sqlite`** — built into Node ≥ 22.13 without a flag; zero dependencies; formally not "Stable" yet.
3. **`sql.js` (WASM)** — no native code, but the database lives in memory and the whole file is written out after every write.
4. **JSON file** — allowed by the assignment, but contradicts the already chosen SQLite without a new strong argument.
5. **ORM (Prisma, etc.)** — Prisma downloads its own binary engines; an extra layer.

## Decision Outcome

**Chosen option: 2**, because it is the only SQLite option with no install risk, and the risk of API changes is contained in one place.

- All DB access goes only through `server/src/db.ts`; it uses `exec`, `prepare().run/get/all`, and its own transaction helper (`BEGIN` / `COMMIT` / `ROLLBACK`). The API almost matches `better-sqlite3`: switching takes ~15 min and one file.
- Schema — `CREATE TABLE IF NOT EXISTS` at server start, no separate migrations.
- The database file `data/studio.db` is in `.gitignore`; the path is set by an environment variable (listed in `.env.example`), tests use a temp file.
- `package.json`: `engines: { "node": ">=22.13" }`; `.nvmrc`: `24`; README: "Node 24 LTS is recommended; `node:sqlite` was chosen to avoid native dependencies". By default, npm only warns about `engines`.

## Consequences

- Good: no native dependencies and no compilation; one dependency fewer.
- Bad: the module is formally not "Stable" — on Node 22 a console warning is possible, and the API may change between Node major versions; there is no ready-made transaction helper.
- Revisit when: the `node:sqlite` API changes or problems appear that `db.ts` can't contain (then `better-sqlite3` with `.nvmrc` on an LTS); or several processes or servers are needed (then Postgres — see the backlog, "Scale").

## More Information

- ADR-015 (generation pool and recovery after a restart), ADR-016 (shot and take model).
