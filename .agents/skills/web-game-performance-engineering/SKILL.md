---
name: web-game-performance-engineering
description: Profile and optimize Surf Run JavaScript, Three.js rendering, asset loading, memory, and frame pacing across desktop and low-end mobile browsers.
---

# Web Game Performance Engineering

## Scope
JavaScript/TypeScript runtime, Three.js rendering, frame pacing, GPU/CPU bottlenecks, memory lifecycle, asset loading, caching, bundle size, and browser compatibility.

## Workflow
1. Establish a baseline with representative devices, scenes, run durations, and frame-time measurements.
2. Profile before optimizing; distinguish CPU, GPU, allocation/GC, network, and asset decode bottlenecks.
3. Inspect render loop, scene graph, draw calls, materials, shadows, particles, texture sizes, and object lifecycle.
4. Prefer reuse, pooling, instancing, culling, and bounded caches where measurements justify them.
5. Dispose geometries, materials, textures, listeners, and audio resources when no longer needed.
6. Use progressive loading and resilient fallbacks; never block the first playable interaction on optional content.
7. Test sustained sessions for memory growth and thermal/frame-rate degradation.
8. Verify both normal and portal build modes.

## Standards
- Avoid per-frame allocations in hot paths where practical.
- Keep simulation time stable under variable rendering frame rates.
- Avoid excessive post-processing and overdraw on mobile GPUs.
- Respect device pixel ratio with a sensible performance cap.
- Treat low-end Android as a first-class target.
- Do not add dependencies without demonstrating need and bundle impact.

## Acceptance
Measured improvement or a documented reason for the change; stable frame pacing; bounded memory; no missing/disposed assets; successful typecheck, tests, and production/portal build.
