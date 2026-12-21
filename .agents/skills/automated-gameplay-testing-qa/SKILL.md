---
name: automated-gameplay-testing-qa
description: Build repeatable gameplay tests, seeded simulations, regression checks, and release QA for Surf Run.
---

# Automated Gameplay Testing & QA

## Scope
Unit/integration tests, seeded run simulation, gameplay bots, state-transition coverage, regression reproduction, visual smoke checks, and release checklists.

## Workflow
1. Inventory existing Vitest suites, simulation boundaries, fixtures, and deterministic random sources.
2. Prefer pure simulation tests for movement, scoring, tricks, collisions, generation, and progression.
3. Add seeded deterministic scenarios with explicit expected invariants.
4. Build simple agents that exercise baseline, aggressive, cautious, and exploratory play styles.
5. Run batches across seeds and difficulty levels; report distributions and outliers, not just averages.
6. Detect impossible obstacle sequences, score exploits, stuck states, softlocks, and resource leaks.
7. Keep flaky browser tests isolated and explain environmental assumptions.
8. Pair automated coverage with manual keyboard/touch smoke tests and real-device QA.

## Required regression categories
- Start, pause, resume, restart, results, and return-to-menu.
- Trick input, combo state, landing quality, scoring, and collision transitions.
- Collectibles, power-ups, objectives, unlocks, and save/load behavior.
- Seeded level generation and obstacle fairness.
- Touch cancellation, keyboard blur, orientation change, and tab visibility.
- Long-session stability and portal build behavior.

## Acceptance
Tests are deterministic, meaningful, and fail on real regressions; simulation reports identify seed/configuration; manual-only checks are explicitly labelled; release checklist records browser/device/build tested.
