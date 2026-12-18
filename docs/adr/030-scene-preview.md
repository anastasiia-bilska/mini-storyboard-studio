---
status: Accepted
date: 2026-12-18
deciders: anastasiia-bilska
---

# ADR-030: Scene preview — a frame-by-frame view of the scene timed by shot durations

## Context and Problem Statement

Mockups 17 and 19 have "Scene preview" and "Preview from here": Anya watches the scene from the start or from a chosen shot. The assignment does not include this, so the feature was postponed. Now there is time, and Anya decided to build it. The generator does not produce video, only 9:16 frames.

## Decision Drivers

- See how the scene plays out in time, before any video is generated.
- A shot without a frame does not drop out of the timeline.
- No new dependencies and no server changes.

## Considered Options

1. **A frame-by-frame player in a dialog.** Each shot holds its frame for as many seconds as its duration.
2. **Stitching frames into a video** on the server (ffmpeg). A real file, but a new dependency and render time.
3. **A grid of frames without timing.** Simple, but the rhythm of the scene is not visible.

## Decision Outcome

**Chosen option: 1**: as in the mockup, on the client, from data already on the board.

- A shot's frame is the approved take, otherwise the latest ready take of the current version.
- A shot without a frame shows the placeholder "Waiting for a ready frame" for its duration.
- There are Play / Pause, Restart, a position slider, "Scene sequence" to jump to a shot, "Open shot", and "Full screen".
- "Preview from here" in the shot header opens the player from that shot.
- "Download video" records the same preview to a file in the browser: frames are drawn on a 9:16 canvas, and `MediaRecorder` writes WebM (or MP4 where WebM is not available). Recording runs in real time, so it takes as long as the scene; in a background tab the durations may stretch a little.
- The timer adds 0.1 s every 100 ms. In a busy tab it may lag a little; for viewing frames this does not matter.

## Consequences

- Good: Anya sees the rhythm of the scene and the gaps in it without a single server call.
- Bad: this is not video from the generator; there is no motion or sound, and the file is the same frames over time.
- Revisit when: the generator starts returning video (then the player will play clips) or the file is needed faster or with exact timing (then server-side rendering with ffmpeg).

## More Information

- Mockups 17-preview, 19-preview-gap; ADR-016, ADR-027.
