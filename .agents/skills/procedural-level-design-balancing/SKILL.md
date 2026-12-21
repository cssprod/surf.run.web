---
name: procedural-level-design-balancing
description: Balance Surf Run obstacle, collectible, and power-up layouts, difficulty curves, risk-reward routes, campaign pacing, and replayability.
---

# Procedural Level Design & Balancing

## Scope
Procedural or authored encounter generation, obstacle/coin/power-up frequency, spacing, lane coverage, readable combinations, difficulty progression, biome identity, and campaign pacing.

## Workflow
1. Read the current level generator and level/campaign data before editing. Preserve the established mode and progression structure.
2. Define measurable constraints: minimum reaction distance, obstacle clearance, lane availability, jump/duck feasibility, and recovery space.
3. Model each obstacle as a gameplay demand with a readable silhouette and counterplay.
4. Generate and validate complete sequences, not isolated objects. Check overlap, occlusion, impossible transitions, and repeated patterns.
5. Place collectibles to communicate safe paths, optional risk, and mastery routes; avoid baiting players into unavoidable collisions.
6. Tune obstacle/collectible density against speed and difficulty, not by a single global spawn-rate increase.
7. Validate every biome and progression tier with seeded reproducible generation.
8. Use simulation and telemetry summaries to detect unfairness, repetition, and dominant strategies.

## Balance principles
- Difficulty should rise through combinations and timing, not merely higher object density.
- Always preserve a readable safe response for baseline play.
- Riskier routes should offer proportionate rewards and clear visual communication.
- Power-ups should be spaced so their effects and value are understandable.
- Distinguish biome identity through mechanics, layouts, palette, and atmosphere without sacrificing readability.
- Avoid deterministic exploit loops and reward farming.

## Acceptance
Seeded runs are reproducible; no impossible mandatory sequences; collectible routes are fair; density and difficulty ramp intentionally; each biome has a distinct but learnable encounter vocabulary.
