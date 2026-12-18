---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-026: Frontend on Feature-Sliced Design without the `pages` and `processes` layers

## Context and Problem Statement

The client is one page of about 12 components (ADR-008): header, shot list, shot panel, takes, editor, scene input. The requirement: the frontend is modular, and each test lives in the module it belongs to. The plan described a flat `client/src/components/`, which does not meet this requirement.

## Decision Drivers

- A test sits next to the module it checks.
- Clear rules on who imports whom.
- A structure the reviewer will recognize.
- Minimum folders and ceremony for a small app.

## Considered Options

1. **Modules by screen area** (`app`, `scene`, `board`, `shot`). The fewest folders, but the import rules are home-made, and `app` becomes a shared hub for everything.
2. **Full FSD** with all layers. A recognizable standard, but `pages` is empty for a single page, and `processes` is deprecated in FSD.
3. **FSD without `pages` and `processes`.** Layers `app` → `widgets` → `features` → `entities` → `shared`.

## Decision Outcome

**Chosen option: 3.** It gives the standard rule "a layer imports only lower layers" and tests in the slice, without layers that would hold nothing here.

- `app/` — providers, theme, `App`.
- `widgets/` — large screen blocks: board header, shot list, shot panel.
- `features/` — user actions: scene split, generation, shot edit, approval.
- `entities/` — board (snapshot and polling), shot, take.
- `shared/` — the `api` HTTP client, the connection banner, utilities.
- Each slice exposes only its `index.ts`. Tests live in the slice's folder.
- Layer boundaries are checked in review, without an ESLint plugin, so no new dependency.

## Consequences

- Good: it is clear where a new thing goes and who depends on whom; tests sit next to the code.
- Bad: roughly twice as many folders and `index.ts` files as in option 1.
- Bad: `client/src/shared` is easy to confuse with the `@studio/shared` package.
- Revisit when: a second route appears (then we add `pages`) or boundary violations show up in review (then an ESLint plugin).

## More Information

- ADR-005, ADR-008; Feature-Sliced Design, https://feature-sliced.design.
