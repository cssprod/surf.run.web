---
name: game-feel-gameplay-engineering
description: Improve Surf Run movement, tricks, jumps, landings, collisions, camera response, and moment-to-moment game feel without changing its identity.
---

# Game Feel & Gameplay Engineering

## Scope
Own the feel and reliability of the active gameplay loop: movement physics, steering, acceleration, drag/friction, momentum, jumps, airtime, trick input, landing windows, collision response, camera follow, and feedback timing.

## Workflow
1. Trace the existing simulation update loop and identify authoritative state, units, coordinate conventions, and fixed/variable timestep behavior.
2. Establish current behavior before changing constants. Instrument speed, lateral position, airtime, trick state, landing quality, and collision state where useful.
3. Tune one connected group of parameters at a time. Prefer centralized, named tuning values over scattered magic numbers.
4. Keep input response immediate while smoothing only the visual response; avoid adding lag to authoritative steering.
5. Make trick commitment, rotation, landing windows, and collision outcomes legible and consistent.
6. Test edge cases: low/high speed, rapid direction changes, simultaneous inputs, interrupted tricks, near-edge landings, pause/resume, and frame-rate variation.
7. Verify the result on keyboard and touch where applicable.

## Design standards
- Controls should be learnable, predictable, forgiving at the margins, and skill-expressive at mastery.
- Momentum should feel intentional; avoid unexplained drift or abrupt speed discontinuities.
- A failed landing should communicate why. A clean landing should feel distinct in animation, sound, VFX, and score.
- Avoid input buffering that triggers unintended tricks or repeated actions.
- Use coyote time/input buffering only where it improves fairness and is consistent with the existing design.
- Keep camera motion stable and readable; avoid nausea-inducing shake or excessive FOV changes.

## Acceptance
No regression in core controls; deterministic and explainable state transitions; clean/rough/fail landing outcomes distinguishable; no frame-rate-dependent physics; existing game flow and visual identity preserved.
