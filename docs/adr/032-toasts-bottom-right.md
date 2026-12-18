---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-032: Notifications in the bottom right corner; Activity shows news of the open scene

## Context and Problem Statement

Notifications ("Shot 2 · Take 1 failed." and so on) appear as a stack on top of the page and do not shift the board (ADR-002). The stack was in the top right corner, 16 px from the top. There it overlapped the header and covered "Scene preview" and the bell. Anya pointed out that this would not do.

The Activity panel collected failures from all scenes in the session. "Open shot" looks for the shot only in the open scene, so for other scenes it showed "Open shot 0". Identical "Shot 2 · Take 1 failed" entries from two scenes could not be told apart. The split summary was appended at the end separately, and the order was hard to read.

## Decision Drivers

- A notification does not cover the buttons used to respond to it.
- There can be several notifications, and they do not shift the board.

## Considered Options

1. **Top right corner, below the header.** Then the stack covers "Retry failed" and "Generate all", and those are exactly what gets pressed after a failure.
2. **Bottom right corner.** There the shot panel has only the prompt text, no buttons.
3. **Shift the content to make room.** This contradicts ADR-002: news does not shift the board.

## Decision Outcome

**Chosen option: 2**: the stack is in the bottom right corner, 16 px from the edge, newest at the bottom. The animation is the same: slide in from the side.

Activity shows only news of the open scene: newest at the top, each failure with its time. The split summary is the scene's first event, so it is at the bottom. A failure remembers its scene and shot number at the moment of failure. News from other scenes is not lost: it is visible when that scene is opened.

## Consequences

- Good: the header and the generation buttons are always reachable.
- Bad: notifications are farther from the bell, so the "notification → Activity" link is less obvious. A failure in another scene is not visible until that scene is opened.
- Revisit when: action buttons appear in the bottom right corner.
