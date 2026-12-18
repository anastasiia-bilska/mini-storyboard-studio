---
status: Accepted
date: 2026-12-17
deciders: anastasiia-bilska
---

# ADR-009: Only the default MUI dark theme, no switcher

## Context and Problem Statement

ADR-001 chose Material UI with the default light theme. The Codex design has both themes (mockups 20-light and 21-dark) and a switcher in the header. Two themes mean twice as many states to check visually, and the switcher is one more thing to persist. The tool is used with images and video, where a dark background distorts how the frame is perceived less. Separately: ADR-001 and the design's interaction map name the package "Material UI Core" — that is the outdated v4 `@material-ui/core`.

## Decision Drivers

- Minimum work and checks.
- 9:16 frames must read without distraction.
- Standard components without a custom theme.

## Considered Options

1. **Light only (the previous decision in ADR-001).**
2. **Dark only.**
3. **Both + a switcher** — as in the design.

## Decision Outcome

**Chosen option: 2**, because one theme means one visual check, and a dark background is better for viewing frames; the reference is the `21-dark.html` mockup.

`createTheme({ palette: { mode: 'dark' } })` with no custom colors; no switcher. The package is `@mui/material` of the current major version, not `@material-ui/core`.

## Consequences

- Good: less code and fewer checks; consistent with the reference mockup.
- Bad: users who prefer a light theme have no choice.
- Revisit when: users ask for a light theme or a custom visual design appears — then `prefers-color-scheme` + a switcher.

## More Information

- ADR-001 (choosing Material UI) — the package name there should be fixed to `@mui/material`; on the theme, ADR-001 is partially superseded by this ADR.
