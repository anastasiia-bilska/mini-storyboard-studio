---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-005: Vitest for logic, React Testing Library for drafts, and one Playwright E2E

Partially superseded by [ADR-033](033-llm-split-stats-and-eval.md): the real LLM is run by `npm run eval:llm`, not `smoke:llm`.

## Context and Problem Statement

Development follows TDD: each test is first run and fails precisely because the behavior is missing (Red), then comes the implementation (Green), then refactoring; for a regression, the bug is reproduced first. We need regression coverage of every decision without overengineering and without an arbitrary target like 100% coverage. The external LLM, time, and randomness (simulator 5–20 s, ~20% errors) must be controllable in automated tests. The budget is 6–8 hours.

## Decision Drivers

- Deterministic, fast tests with no network.
- The logic from the grading criteria (limit of three generations, bounded LLM retries, persistence after a restart) is covered directly.
- Proof that UI, API, queue, and DB are wired correctly — at least for the main scenario of the assignment.
- Don't duplicate the same scenario at every level.

## Considered Options

1. **Unit + integration only (Vitest)**, E2E goes to the backlog, the end-to-end path is checked by hand.
2. **Vitest + React Testing Library + one Playwright E2E.**
3. **Several E2E tests** (errors, editing, drafts) — they duplicate the integration and draft tests, +2–3 h.

## Decision Outcome

**Chosen option: 2**, because one E2E is the only test that proves the done criterion of Step 4 ("from a scene to all shots approved, without leaving the board") and persistence after a reload in a real browser, and after the move to polling (ADR-002) it is stable.

- **Vitest, unit:** validator (shape, 2–6 s, characters from the database, words ≤ duration × 2.5, speaker among the shot's `characters`, verbatim dialogue), word counter, the "1 + 2 corrections" loop with an LLM test double, three-slot pool, simulator, image prompt assembly.
- **Vitest, integration:** `fastify.inject` + SQLite in a temp file; restart = close the app and start a new one on the same file; atomic shot edit; 409 lock; provider errors.
- **React Testing Library:** drafts only (ADR-004).
- **Determinism:** `random`, `sleep`, and the LLM client are passed in as dependencies; no global fake timers (they often hang in promise chains).
- **One E2E (Playwright),** a separate `npm run test:e2e`, not part of `npm test`. Written first as the feature's acceptance test and stays red until the whole path works. Scenario: paste a scene → shots → "Generate all" → one take fails → retry → approve all → "N of N" → reload → same state. A server test mode just for E2E: an LLM test double with a valid list, simulator delay of 50–200 ms, deterministic errors (for example, every 3rd take). Selectors by roles and labels, not by MUI classes.
- **Real LLM** — a separate `npm run smoke:llm` outside `npm test`; run results go into README / AGENT_LOG.

## Consequences

- Good: logic is tested without a network or a browser; there is proof of the main scenario; role-based selectors force an accessible UI.
- Bad: ~1–1.5 h for the E2E and the server test mode; the Playwright browser is a separate download, and we need to check it doesn't break `npm install && npm run dev` on a clean machine; secondary UI scenarios have no automated tests and are checked by hand.
- Revisit when: UI regressions appear that one E2E doesn't catch, or there are several developers — then add E2E tests for errors and editing; or the E2E becomes flaky — first look for the cause in the server test mode instead of adding retries.

## More Information

- ADR-002 (polling), ADR-004 (drafts).
