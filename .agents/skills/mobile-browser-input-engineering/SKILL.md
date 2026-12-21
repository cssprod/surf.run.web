---
name: mobile-browser-input-engineering
description: Engineer consistent touch, mouse, keyboard, and controller input plus responsive browser behavior for Surf Run.
---

# Mobile & Browser Input Engineering

## Scope
Input mapping, touch gestures, pointer lifecycle, keyboard handling, optional gamepad support, sensitivity, dead zones, browser viewport behavior, orientation, focus, and mobile browser quirks.

## Workflow
1. Inventory all current input paths and document their action mapping.
2. Normalize inputs into semantic game actions; keep device-specific event handling outside gameplay rules.
3. Handle pointer down/move/up/cancel, lost focus, visibility changes, multi-touch, and pointer capture safely.
4. Prevent page scrolling/zoom only within the actual gameplay control surface; do not break normal menu scrolling or accessibility.
5. Support keyboard focus and avoid stuck keys after blur, tab changes, or interrupted gestures.
6. Test portrait/landscape transitions, safe areas, browser chrome resizing, DPR changes, and touch target sizes.
7. Measure input-to-response latency and ensure UI overlays do not leak input into gameplay.

## Standards
- Touch controls must be discoverable, comfortable, and responsive on small screens.
- Mouse and touch should not accidentally double-trigger through compatibility events.
- Use Pointer Events where compatible with the existing codebase.
- Respect reduced-motion and accessibility preferences.
- Keep input mappings consistent across tutorials, settings, and gameplay.
- Do not add a controller feature unless the complete path can be tested.

## Acceptance
No stuck or ghost input; no unintended browser gestures during active play; controls remain usable across viewport/orientation changes; menus retain normal browser interaction; keyboard/touch behavior matches the documented mapping.
