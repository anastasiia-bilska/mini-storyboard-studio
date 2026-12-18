---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-012: Fastify and npm workspaces `client` / `server` / `shared`

Recorded 2026-12-17 from a decision made in the previous session.

## Context and Problem Statement

The assignment: TypeScript, React + Vite, Node.js with Fastify or Express, started with `npm install && npm run dev`; reviewers check "whether the logic is separate from the interface". The shot validation rules are needed both by the server (to check the LLM response) and by the client (word counter and field errors while editing).

## Decision Drivers

- One set of rules for the server and the client.
- Business logic separate from the UI and HTTP.
- One `npm install` and one `npm run dev` from the root.

## Considered Options

1. **Express + a single package** — the most familiar; shared code goes through relative imports between the client and server folders.
2. **Fastify + npm workspaces** (`client`, `server`, `shared`).
3. **Fastify + Turborepo / pnpm** — an extra tool and a risk for the "`npm install`" start.

## Decision Outcome

**Chosen option: 2**, because workspaces are built into npm with no extra tools, and `shared` makes the shared rules explicit.

- `shared`: Zod schemas, rules (duration, words, characters, verbatim dialogue), word counter, image prompt builder — pure functions with no I/O.
- `server`: Fastify, LLM client, generation pool, `db.ts`; business logic lives in services, routes only call them.
- `client`: React + Vite + MUI; Vite proxy for `/api`.
- The root `npm run dev` starts the server and the client together. Splitting shared and server-only validators lets lines be edited by hand without requiring them to match the original dialogue verbatim.
- Fastify: built-in schema validation and `inject` for integration tests without a network.

## Consequences

- Good: one source of rules; the logic is visibly separate from the UI; integration tests via `inject`.
- Bad: setting up workspaces and TypeScript references between packages takes time; starting two processes from one script needs a small utility or `npm run --workspaces`.
- Revisit when: there are many packages or build caching is needed — then a monorepo tool.

## More Information

- ADR-005 (tests), ADR-006 (shot contract), ADR-011 (`db.ts`).
