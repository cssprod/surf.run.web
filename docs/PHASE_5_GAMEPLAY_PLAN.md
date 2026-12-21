# Phase 5 — biome gameplay, trick variety and reward feedback

Branch: `recovery/december-09-baseline`

Status: audit and measurement setup. This document does not claim a live-device playtest or a completed balance pass.

## Identity and compatibility constraints

- Preserve Surf Run's current art direction, camera, wave-face presentation, music identity and UI language. This is polish and completion, not a redesign.
- Keep continuous lateral steering across the full wave face. Do not add fixed lanes, snap rails or lane-change controls.
- Keep deterministic simulation authoritative. Presentation feedback may react to simulation events but must not alter score, state or replay output.
- Preserve biome order, pearl IDs, tube spans, course lengths and authored set pieces unless a specific fairness defect is demonstrated.
- Edit source course layouts only through `levels/overrides.json`; regenerate derived levels, par, rivals, handoff and golden replay data through existing scripts.

## Current evidence and baseline

Latest recovery verification at `4b569d6`: 510 of 511 tests passed; the sequential-trick regression failed. The level suite passed stock-loadout clean-bot completion and deterministic replay for all six campaign levels. This is automated coverage, not human playtest evidence.

The simulation's `RunSummary` exposes distance, score, coins, best combo, airs, tricks, spins, 720s, flips, grabs, best trick, tube loops, perfect launches, near misses, smashes, dodges, ducks, stumbles, shields, ramps, air time, wall time and top speed. The local beta export now records compact run-end trick/risk counters plus one `trick_land` event per successful trick landing (label, points, combo, clean flag and airtime). `tools/beta-report.mjs` summarizes landing count, clean rate, points per landing, points per air-second, average airtime and common trick labels by level. Data remains in the browser until the tester explicitly exports it; no external analytics provider is added. This is descriptive telemetry, not a matched-cohort balance result: compare board, trick unlock, equipped grab, level, and airtime before tuning values.

## Current scoring inputs (baseline; do not change without evidence)

| Mechanic | Current value |
| --- | ---: |
| Spin base score | 200 |
| Flip / front-flip base score | 300 |
| Clean landing bonus | 100 |
| Repeated identical trick multiplier | 0.5 |
| Grab scoring rate | 300 points/second × equipped grab multiplier |
| Minimum grab hold | 10 ticks |
| Combo time | 5 seconds |
| Combo step | 0.5× per additional combo step |
| Combo cap | 5× |
| Perfect-launch bonus | 50 |
| Tube loop | 500 |
| Near miss | 25 |
| Smash | 50 |
| Shark dodge | 100 |
| Coin / pearl | 10 / 100 |

The landing events now carry level, board, trick unlock level, equipped grab index, upgrade kit and seed. The beta report groups by level/loadout and then reports each landing label's sample count, clean rate, average points, points per air-second and average airtime. This makes spin/flip/grab strategies comparable without mixing unlike boards or unlock states; small samples remain descriptive only.

The landing pipeline applies stale reduction to a repeated trick before applying the combo multiplier. A repeated trick at a sufficiently high combo may therefore score more than its first occurrence. This is a balance question to measure, not proof of an exploit. Grab score scales with hold duration and equipped-grab multiplier. Compare these paths under equal airtime, board, trick unlock and combo conditions before tuning.

## Score and risk-reward measurement protocol

For each deterministic replay, capture final score and distance; score deltas attributable to trick landings, pickups and event bonuses; trick family/label, airtime, grab ticks, clean/unclean landing, stale multiplier and combo multiplier at each landing; launch attempts, successful landings, stumbles and wipeouts; board, trick unlock level, equipped grab, tuning hash, course hash and replay seed.

Compare matched cohorts: spin-only vs flip-only; spin/flip plus grab vs the same trick without grab; first occurrence vs repeated identical label; varied sequence vs repeated single-family sequence; clean vs merely upright landings; and low, middle and capped combo tiers.

Report score per successful landing, score per air-second, score per run, clean-landing rate and wipeout/stumble rate. Separate deterministic bot capability from human execution. Bots are regression probes, not a substitute for player preference data. Do not tune from one maximum-score run or cohorts with materially different airtime/loadout.

## Biome-specific gameplay pass

### Coral Shallows
- Preserve Coral Garden / Coral Air / Coral Run's ramp-to-air-reward identity.
- Validate air rewards are inside reachable arcs and the landing line leaves a readable next decision.
- Check coral silhouettes and hazard/reward contrast against the bright shallow-water palette.

### Bioluminescent Night
- Preserve Night Run / Night Reef / Night Swarm's luminous night identity.
- Audit reward-trail readability and hazard silhouettes at normal mobile brightness; do not solve visibility by flooding the screen with glow.
- Keep moving threats distinguishable from decorative bioluminescence.

### Hurricane Alley
- Preserve Storm Bolts / Storm Air's storm and gust identity.
- Ensure gust direction and moving threats are telegraphed before they materially alter the rider's line.
- Test both wave-face approaches and avoid stacked corrections with no recovery space.

### Arctic Fjord
- Preserve Arctic Berg / Arctic Air's ice and open-water identity.
- Check berg envelopes, drifting ice and air-sequence landing space at faster campaign speeds.
- Keep the safe route legible without flattening deliberate obstacle formations.

### Lava Tubes
- Preserve Lava Narrow / Lava Run's confined tube and heat identity.
- Check wall-hazard spacing, tube-mouth warning, loop commitment and exit recovery.
- Retain the existing Lava Run shoulder reward correction; do not restore centre reward bait into the centre-rock line.

For every candidate layout change, evaluate complete collision envelopes and moving-threat trajectories, reaction time at compiled speed, ramp reach, jump arc, air steering, landing and the next obstacle. Preserve reward totals and IDs unless a separately documented economy change is justified.

## Trick variety and feedback

The simulation supports front/back flips, spin direction and rotation, equipped grabs, clean landings and combo progression. First verify that the sequential-trick regression is testing two genuinely separate, reachable ramp launches; do not alter scoring or physics to satisfy a brittle fixture.

Presentation priorities:
- Make clean landings feel crisp and distinct through the existing clean cue, toast and haptic path.
- Make high-value or multi-step combos feel progressively rewarding without repeating a loud effect on every tick.
- Keep trick names and score feedback readable while the rider remains visible.
- Preserve accessibility through existing sound/haptic settings; visual feedback must communicate success without audio.
- Avoid overlapping audio voices and haptics during dense pickup or hazard sequences.

Any new cue should be event-driven, short, mix-tested against existing music and ambience, and covered by headless event-routing tests. Do not add simulation event bits unless the current event contract cannot express the required feedback.

## Acceptance gates

1. Resolve the sequential-trick regression with a test proving two distinct ramp launches and two landings; preserve mechanics unless source-level evidence demonstrates a defect.
2. Produce a replay-derived score contribution report across matched trick cohorts; document sample size and limitations.
3. Complete targeted biome route audits and change layouts only where a reproducible fairness/readability issue exists.
4. Regenerate derived level/par/rival/handoff/golden artifacts after source layout changes.
5. Pass typecheck, full test suite, all six campaign bot/replay checks, deterministic golden replay checks and portal build.
6. Conduct normal-speed keyboard and touch playtests, then physical Android/iOS checks for input feel, readability, audio mix and haptics. Automated checks cannot certify these.
7. Keep publishing manual-only. No deployment, merge or branch switch is part of this phase.
