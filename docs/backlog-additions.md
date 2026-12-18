# Backlog additions (2026-12-17)

Add to `docs/backlog.md` from the previous session.

## Deferred in this session

- SSE / server push instead of polling: see ADR-002, the revisit conditions are there.
- Cancelling takes in the queue (`queued`): see ADR-003.
- Fix the package name in `docs/adr/001-material-ui.md`: `@mui/material`, not `@material-ui/core`.

### If time allows (in order of value)

1. Separate messages for a network error, 429 (rate limit), and an invalid key.
2. A separate attempts table for analytics across many scenes (an attempt summary with tokens already exists: ADR-019).
3. Automatic retries of network errors (separate from the two correction attempts), with backoff and a limit.

### Deferred unconditionally

- A snapshot of the image prompt in each take (the shot version number is enough for now).
- A second LLM provider and a way to switch between them.
- A classic screenplay format (Fountain / Final Draft) for checking dialogue is verbatim, or importing `.fdx` / `.fountain`: see ADR-017.
- From the Codex design: shot reordering (16-reorder), the scene player (17, 19), the mobile view (10-narrow), a separate 429 screen (14), the bell and activity log, the "All / To review" filter, the light theme.

## Split analytics: deliberately not done (ADR-033)

- **Langfuse and tracing.** There is one user, and SQLite already keeps every attempt. Add when splits run on more than one machine, or the raw prompt and answer of a failed attempt are needed (they are not stored).
- **An LLM judge.** It costs calls, and the judge itself has to be checked. Add when code checks are not enough, for example for "every action of the scene is in some shot".
- **An eval gate in CI.** The free tier quota is small, and the repository becomes public (ADR-024). Add when more than one person changes the prompt.
- **An analytics dashboard in the UI.** A terminal table is enough for now. Add when there is more than one user (see "Scale" below).
- **Saving eval reports.** Two prompt versions are compared by copying the two tables. Add a JSON report when this is done often.

## Scale: 8,000 creatives per day

### Load estimate (assumptions, verify with measurements)

| Quantity | Assumption | Result |
|---|---|---|
| Shots per scene | ~8 (8–10 in the example) | 64,000 shots/day |
| Takes per shot | ~2 (20% errors + choice) | ~130,000 generations/day |
| Working hours | 8 h, peak ×2–3 the average | ~4.5 generations/s on average, ~10–15/s at peak |
| Generation duration | ~12.5 s on average | ~55 concurrent generations on average, ~150 at peak (Little's law) |
| LLM calls | 1–3 per scene | ~10–24k calls/day: the free quota won't be enough |
| Manual approval | ~15 s per shot | ~270 person-hours/day ≈ 35 producers on a full shift |

Conclusion: the technical side scales with standard tools; **the bottleneck is manual review and approval**, not the server.

### Which decisions would change

| Topic | The assignment | At 8,000/day |
|---|---|---|
| Storage | SQLite, one process | Postgres; several API instances |
| Queue | In-memory pool of 3 slots + recovery from SQLite | A durable queue (pg-boss on Postgres or BullMQ + Redis), separate workers; a global concurrency limit based on the provider quota, not the constant 3; retries with backoff, idempotency, dead-letter |
| Fairness | FIFO | A user-aware queue: one producer's "Generate all" on 50 shots doesn't block others; priorities |
| Images | Placeholder URL | Object storage + CDN; auto-deletion of unapproved takes after N days |
| LLM | Free Gemini, a second provider later | Paid tier, a rate limiter sized to the quota, a fallback provider, a cache keyed by hash(scene + characters + prompt version), prompt versioning, a set of reference scenes for regression, error metrics for each validation rule |
| UI updates | Polling a full snapshot | Polling stays acceptable: the load grows with the number of open tabs, not creatives (100 tabs × 0.5 requests/s = 50 requests/s); first ETag / a `since` cursor, SSE + pub/sub only if needed |
| Users | One, no authentication | Authentication, projects, a scene catalog with search and pagination, optimistic locking by shot version between different people |
| Drafts | localStorage, abandoned ones are not cleaned up | Autosaving drafts to the server, tied to the user; nothing in the browser, or only for the session, cleared on logout. Reason: the texts of unpublished scripts are intellectual property; they must not be left as plain text in the browser profile on shared or stolen laptops |
| Observability and cost | Logs | Queue depth, wait time, error rate, cost per scene, a daily budget with alerts |
| Product | Manual approval of every shot | Reduce manual work: automatic preselection of a take, reviewing the whole scene, batch approval |

### What would stay the same

The validation rules in `shared`, the "1 + 2 corrections" loop, the "shot → takes with a version and a prompt snapshot" model, locking editing during generation (ADR-003).

### Measure before designing

Shots per scene, takes per shot, the daily and peak profile, real quotas and latencies of the image and LLM providers, how many people do the approving.
