---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-020: Implementation in tiers with a ~8 h cutoff and a list of what is not done in the README

## Context and Problem Statement

The agreed decisions (ADR 002–019) together add up to ~9.5–10 h of work. The assignment's guideline is 6–8 h. Also, the assignment directly advises: better to do less but do it well, and write in the README what is not done and why. Cutting decisions before starting means losing them even if time is left. But implementing everything in no particular order risks submitting half-done features and a README that does not match the code.

## Decision Drivers

- A working end-to-end path from the assignment matters more than extra features.
- The docs cannot be squeezed: the "Code and honesty" criterion penalizes a README that drifts from the code.
- Each tier must end with a working app, so the submission can stop at any boundary.
- The order of extra features is set by their value for the evaluation.

## Considered Options

1. **Implement everything as agreed** (~9.5–10 h). We go over the guideline, and there is a risk the docs get rushed at the end.
2. **Cut Tiers 2–3 now.** We fit the time, but lose features even when time is left.
3. **Tiers by priority, docs as a separate reserve, a ~8 h cutoff.**

## Decision Outcome

**Chosen option: 3.** It keeps the submission within the guideline and does not throw decisions away in advance.

| Order | Tier | Contents | ~Time |
|---|---|---|---|
| 1 | Tier 0 — the assignment's requirements | Monorepo, DB, polling; split: 4 rules, 1+2 loop, attempt summary, key and errors, `extras`; simulator, pool, recovery; board: list and panel, statuses, takes, retry, approval, editing with locking, progress, "Generate all"; empty state, waiting, errors without layout jumps; E2E | ~6 h |
| 2 | Docs — reserve, not cut | README (setup, architecture), AGENT_LOG, `.env.example`, `smoke:llm`, checking `npm install && npm run dev` in a clean folder | ~1 h |
| 3 | Tier 1 | Verbatim dialogue check (ADR-017), thumbnails in rows (ADR-008), "Retry failed" | ~40 min |
| 4 | Tier 2 | `title`, `shot_type`, `setting` (ADR-006); drafts in localStorage (ADR-004); scene switcher (ADR-010) | ~1 h |
| 5 | Tier 3 | Image prompt and a collapsed block with it; "Remove approval" (ADR-016) | ~35 min |

- After 1 and 2, the cutoff is ~8 h of work in total. Tiers 1–3 are done in order until we reach the cutoff.
- The docs are written after Tier 0, before Tiers 1–3. Each next feature is added to the README together with the code.
- Everything we did not get to is honestly listed in the README: "not implemented due to time", with a link to the ADR.
- A feature is either fully done with tests, or not started. Nothing half-done is submitted.

## Consequences

- Good: the reviewer gets a working end-to-end path and a README that matches the code. The submission can stop at any tier.
- Bad: Tiers 2–3 may not make it into the submission, even though they have ADRs with status Accepted. The gap between the ADRs and the code is explained in the README.
- Revisit when: Tier 0 takes noticeably more than ~6 h. Then we revisit its contents rather than cut the docs.

## More Information

- ADR 004, 006, 008, 010, 016, 017; working notes (not in the repo); the assignment, the section about the README.
