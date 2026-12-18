---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-013: Gemini as the first LLM provider; the app also works without a key

Recorded 2026-12-17 from a decision made in the previous session.

## Context and Problem Statement

The assignment suggests free keys: Gemini (AI Studio, no card), Groq, or OpenRouter free models. We need a structured JSON list of shots and retry calls with the errors sent as a continuation of the conversation. A reviewer may run the app without a key.

## Decision Drivers

- Free and no card.
- Reliable JSON output (structured response mode).
- The app starts and shows saved data even without a key.

## Considered Options

1. **Gemini** via AI Studio.
2. **Groq** — fast, free, different models and limits.
3. **OpenRouter (free models)** — availability of free models is unstable.

## Decision Outcome

**Chosen option: 1**, because the key needs no card, and JSON mode reduces the share of format errors.

- Model — candidate `gemini-3.5-flash-lite`; **not proven optimal**: check that the model and quotas are current before implementation; the model name is an environment variable.
- The LLM client is a single function dependency (ADR-005), so it is swapped in tests, and a second provider can be added without changing the split service.
- No key: the app starts, saved data is available, and the split shows a clear explanation (ADR-007).
- A second provider is required in the next iteration; the switching mechanism is not defined (backlog).

## Consequences

- Good: free; JSON mode; a reviewer without a key sees an explanation, not a crash.
- Bad: free tier quotas are limited; one provider is a single point of failure.
- Revisit when: real runs show instability or the quota runs out, or the pre-implementation model check shows the candidate is unavailable.

## More Information

- ADR-007 (LLM errors), ADR-014 (correction loop), open question 7 in the working notes (not in the repo).
