---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-033: Split analytics from stored attempts and an eval set of scenes (partially supersedes 005, 018)

Partially supersedes ADR-005 and ADR-018 (the parts about `npm run smoke:llm`, the assignment scene 5 times): `npm run eval:llm` replaces it.

## Context and Problem Statement

We want to see how well the LLM split works and to improve it with numbers, not by feel. The data is mostly there already: every split keeps its attempts with the errors sent back to the model, tokens and time (ADR-019), and every shot keeps its version, so an edit after the split is visible. What is missing:

- which model and which prompt made a split, so a prompt change can be compared with the one before;
- a fixed set of scenes to try a prompt on before it ships: `smoke:llm` runs one scene;
- checks for answers that pass the validator but are still wrong. The validator already guarantees the hard rules (shape, 2–6 s, known characters, words, verbatim dialogue), so measuring only them measures the correction loop.

The author's other project, IT PULSE UA, has an eval harness with a labelled dataset in Langfuse, a pure scorer and a PR gate. We take the pattern of a pure scorer plus a fixed case list (its planner eval), not the infrastructure.

## Decision Drivers

- Reuse what is stored; no new services or dependencies.
- The same numbers for real use and for the eval, so they can be compared.
- Checks that give the same verdict for the same shots.
- Stay inside the free tier quota (~15 requests a minute, ~500 a day, ADR-018).

## Considered Options

1. **Stats from SQLite, an eval set with code checks, both printed in the terminal.**
2. **Langfuse traces and datasets, as in IT PULSE UA.**
3. **An LLM judge** for what code cannot check (for example "every action of the scene is in some shot").
4. **An eval gate in CI** on pull requests that touch the prompt.
5. **An analytics dashboard in the UI.**

## Decision Outcome

**Chosen option: 1.** Options 2–5 are deferred, each with its condition, in `docs/backlog-additions.md`.

- **Tracking.** Each scene stores `model` and `prompt_version`. `prompt_version` is the first 8 hex digits of a SHA-256 of the prompt templates, rendered with the seeded characters, and of the JSON response schema the model gets (`PROMPT_VERSION` in `server/src/llm/prompt.ts`). A different character list is data, not a new prompt. Scenes split before this change have `null` in both and are reported as "before tracking".
- **`npm run stats`** reads the app's database (`DB_PATH`) and prints one row per model and prompt version:
  - success and **first pass** (valid on the first call) as a share of the splits the model decided: done, or `Validation failed` after the last correction;
  - mean attempts;
  - infrastructure failures (failed call, server restart, crash), counted apart and kept out of the rates: they say nothing about the prompt;
  - issues by rule (`json`, `schema`, `duration`, `characters`, `words`, `speaker`, `dialogue`; `issueRule` in `shared`);
  - tokens and seconds per split, nearest-rank p50 and p95;
  - **edited**: the share of shots of successful splits that Anya edited afterwards (`version > 1`). It is the one quality signal the validator cannot see.
  The aggregation is a pure function (`server/src/stats.ts`); the query is in `db.ts` (ADR-011). Without the database file it stops with a message instead of creating an empty one.
- **`npm run eval:llm`** replaces `smoke:llm`. Six scenes, three runs each, through the real `splitScene`: the assignment scene, no dialogue, a long monologue, an unknown speaker, a time jump, parentheticals. Each scene has checks the validator does not make: Claire is not in shot 1 before she arrives, the waiter is in `extras`, the setting changes after `LATER` (a missing setting fails the check), the pieces of one long line stay in consecutive shots, a scene without dialogue gets no lines, the waiter's line is not given to Maya, no `(quietly)` inside a line (the prompt does not ask for this yet: a first target for the improvement loop, not a model error), nobody who is not in the scene. The eval prints a row per case and the same summary as `stats`, keyed by the prompt version. It pauses 4.5 s per call after each split (~13 calls a minute), so the measured time stays the model's own. At most 54 requests. It is a report, not a gate: it exits 1 only without a key.
- **Improvement loop:** `stats` shows the rule the model trips on most → change the prompt → `eval:llm` on the old and the new prompt version → keep the change if first pass grows and the checks do not drop.

## Consequences

- Good: no new dependencies; real use and the eval are read the same way; a prompt change has a before and after.
- Bad: three runs per case show a trend, not a significant difference. The checks are hand-written for six scenes and miss what they do not name, such as the order of actions. Results are printed, not kept: to compare, the two tables are copied by hand.
- Revisit when: the two tables are compared often (then save the report to a file); a check is needed that code cannot make (option 3); more than one person changes the prompt (option 4); more than one user (option 5, and see "Scale" in the backlog).

## More Information

- ADR-011, ADR-014, ADR-018, ADR-019.
- IT PULSE UA: ADR 0012 (extraction eval harness), ADR 0021 (planner eval).
