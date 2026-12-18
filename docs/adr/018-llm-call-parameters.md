---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-018: LLM call parameters — `fetch` without an SDK, JSON schema from Zod, default temperature, 30 s timeout

Refines ADR-013 (Gemini as the first provider).

Partially superseded by [ADR-033](033-llm-split-stats-and-eval.md): `npm run eval:llm` (six scenes, three runs each) replaces `smoke:llm`.

## Context and Problem Statement

Splitting a scene takes up to three calls (ADR-014). We need: as few format errors as possible, so attempts are spent on substance; a controlled wait time; no extra dependencies; honest quality numbers from real runs. Free tier limits of `gemini-3.5-flash-lite`, according to third-party sources, are ~15 requests/min, ~250K tokens/min, ~500 requests/day; Google does not publish them officially, limits are per project and reset at midnight Pacific time.

## Decision Drivers

- Zero new dependencies.
- One schema for validation and for the requirement sent to the model.
- A timeout that does not eat the correction attempts.
- Real runs within the daily quota.

## Considered Options

1. **The official `@google/genai` SDK** — more convenient, but one more dependency.
2. **`fetch` to the REST `generateContent`** + JSON mode with a schema.
3. **No JSON schema**, only an instruction in the prompt — more format errors.
4. **Temperature 0** — more predictable, but for Gemini 3 models Google advised against lowering the temperature.

## Decision Outcome

**Chosen option: 2 with the default temperature**, because it means zero dependencies, and the schema removes most format errors.

- Model — `gemini-3.5-flash-lite` by default, variable `GEMINI_MODEL` in `.env.example`. Before implementation, check the limits on the Rate Limits page in AI Studio.
- The call is a single function dependency on `fetch`; the timeout uses the built-in `AbortController`.
- Response — JSON mode with a schema generated from the shot Zod schema by the built-in `z.toJSONSchema` (Zod 4). It is the same schema that checks the response in `shared`.
- Temperature is not set (default); its effect is checked in real runs.
- Timeout — 30 s per call; up to ~90 s for the whole split. A timeout is a call failure, not a correction attempt: a generic message and "Try again" (ADR-007). While waiting, the UI shows "attempt N of 3".
- `npm run smoke:llm`: the scene from the assignment 5 times in sequence; for each run — number of attempts, errors per rule, tokens, latency. Up to 15 requests — within the daily quota. The results table goes in the README / AGENT_LOG.

## Consequences

- Good: no new dependencies; fewer format errors; honest quality numbers.
- Bad: without an SDK, new API features and request retries have to be written by the author; the default temperature is less predictable than 0; the limits are unofficial and may change.
- Revisit when: `smoke:llm` shows frequent failures after three attempts (first the prompt and the error messages, then the temperature), the model is unavailable on the free tier, or a second provider is added (then maybe a shared SDK such as Vercel AI SDK).

## More Information

- ADR-007, ADR-013, ADR-014.
- [Rate limits — Gemini API](https://ai.google.dev/gemini-api/docs/rate-limits).
