---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-022: A short Loom (1–2 min) following the E2E scenario, from the docs reserve

Corrected 2026-12-17: it was first recorded as 3–4 min, but the assignment says plainly "Loom — 1–2 minutes". This was the assistant's mistake; the decision does not change, only the length and the editing do.

## Context and Problem Statement

The assignment allows a Loom as an optional 1–2 minute extra ("a plus, but not required"). The strongest parts of the work are queue recovery after a restart (ADR-015) and the summary of split attempts (ADR-019). Both are hard to show in the README. The reviewer may not run the project or may not have a Gemini key. The docs reserve is ~1 h (ADR-020).

## Decision Drivers

- Show the working flow without installing anything or needing a key.
- Do not use up the whole docs reserve.
- Do not spend time on a separate script and rehearsals.

## Considered Options

1. **A short Loom from the docs reserve** (~15–20 min).
2. **A Loom only if there is time left after the cutoff.** The reserve stays whole, but the Loom will most likely never happen.
3. **No Loom.**

## Decision Outcome

**Chosen option: 1.** It shows what the reviewer would otherwise not see, and it costs ~20 min.

- 1–2 min; the generation wait is cut out in editing (trimming in Loom). The scenario follows the E2E test:
  - paste a scene;
  - see the attempts summary;
  - Generate all;
  - a take error → Retry;
  - approve;
  - restart the server — the queue recovered.
- Recorded after the README and AGENT_LOG, within the docs reserve (ADR-020).
- The Loom link goes in the README and in the message to the contact at submission.

## Consequences

- Good: in a few minutes the reviewer sees the end-to-end path, recovery, and the attempts summary.
- Bad: ~40 min is left in the docs reserve instead of ~1 h. If Tier 0 runs long, Tiers 1–3 get cut earlier.
- Revisit when: the docs reserve is at risk (README or AGENT_LOG not ready). Then the Loom moves below the cutoff.

## More Information

- ADR-015, ADR-019, ADR-020, ADR-005 (E2E scenario).
