---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-025: `.npmrc` with `engine-strict=true` — stop the install on an old Node

Refines ADR-011.

## Context and Problem Statement

ADR-011 chose the built-in `node:sqlite`, which needs Node ≥ 22.13, and set `engines: { "node": ">=22.13" }`. But by default npm only warns about `engines`. On Node 20, `npm install` passes, and then `npm run dev` fails with the unclear error `No such built-in module: node:sqlite`. The assignment strictly requires `npm install && npm run dev` to start without errors.

## Decision Drivers

- The reviewer should understand right away what is wrong and what to do.
- Minimum code.
- The failure should happen at the first step, not in the middle of the work.

## Considered Options

1. **Leave it as is.** On Node 20, an unclear error on `dev`.
2. **Check the version at server start.** 3 lines of code, but the failure only happens on `dev`.
3. **`.npmrc` in the root with `engine-strict=true`.** One line of config.

## Decision Outcome

**Chosen option: 3.** It covers the risk with one line: `npm install` on Node < 22.13 stops right away with an `EBADENGINE` error that names the required version.

- `.npmrc` in the monorepo root: `engine-strict=true`.
- `engines` (`>=22.13`) and `.nvmrc` (`24`) stay as per ADR-011. In the README, the section on running the app starts with the Node version requirement.
- When checking the install in a clean folder (ADR-020, docs), we also check that Node 20 really gives a clear error.

## Consequences

- Good: a clear error already at install time, zero code.
- Bad: on an old Node the app does not install at all. But without `node:sqlite` it would not work anyway.
- Revisit when: we move from `node:sqlite` to `better-sqlite3` (ADR-011, "Revisit when"). Then we also revisit the Node version requirements.

## More Information

- ADR-011, ADR-020; the assignment, section "What to submit".
