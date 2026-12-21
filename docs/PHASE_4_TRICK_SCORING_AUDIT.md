# Phase 4 — trick variety, scoring and landing feedback audit

Branch: `recovery/december-09-baseline`

## Existing behavior verified in source

- Big-air tricks include front/back flips, spin direction/rotation, and the equipped grab. Grab score scales with hold duration and the equipped grab's multiplier.
- Clean landings add the configured clean bonus when spin and flip alignment are within the clean threshold.
- Repeating the immediately previous trick label applies the configured stale multiplier.
- Successful tricks, tube loops and shark dodges advance the combo. The multiplier grows linearly and is capped by `comboMax`; the combo timer drains while riding outside a tube.
- Hits and revives break the combo. Perfect launches, near misses, smash-throughs and selected wall boosts can refresh it.
- The HUD already displays the live combo multiplier and draining timer. Landing feedback already includes a clean-landing sound, trick sound, combo sound, toast and haptic feedback. Loop and dodge events also have feedback.

## Phase 4 regression coverage added

- A varied sequence (clean 360 followed by a clean backflip) keeps the combo and avoids same-label stale decay.
- The combo multiplier is asserted at its early, middle and capped values.
- Existing coverage continues to assert same-label stale decay, clean landing scoring, combo progression and combo timeout.

## Balance decision

No score constants or handling physics were changed in this pass. The source and frozen handoff spec agree on the current scoring rules, and the repository's golden replay suite treats changes to simulation rules, tuning and trick data as compatibility changes. There is not yet enough representative player telemetry to justify changing the 50% stale multiplier, 100-point clean bonus, grab scoring rate or combo curve.

The next balance decision should be based on replay-derived score contribution by category (spin, flip, grab, tube loop, dodge, near miss and pickups), plus a larger playtest sample. In particular, compare grab-heavy and spin/flip-heavy runs before deciding whether a single trick family dominates scoring.

## Presentation

The existing audio/toast/haptic feedback for clean landings and combos is already present. Further VFX or audio layering should be tested in the live game for readability and mix balance rather than adding redundant effects by assumption.

## Validation boundary

This audit and its tests do not certify physical-device frame rate, audio mix, input latency or player-perceived balance. No deployment, branch switch or merge is part of Phase 4.
