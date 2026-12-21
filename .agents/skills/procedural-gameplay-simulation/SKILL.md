---
name: procedural-gameplay-simulation
description: Use seeded bots and Monte Carlo-style simulation to test Surf Run level fairness, score balance, progression, and edge cases.
---

# Gameplay Simulation & Balance Research

## Purpose
Provide quantitative support for decisions about difficulty, spawn layouts, tricks, scoring, and progression. Simulation supplements—not replaces—human playtesting.

## Method
1. Identify pure or isolatable simulation logic and its actual input/output contracts.
2. Use fixed seeds and record configuration, code revision, and simulator version.
3. Create representative policies: novice-like cautious, average, aggressive/high-risk, and skilled/optimal.
4. Run enough trials to estimate distributions and tail risks; report sample size and uncertainty.
5. Track completion, collision, collectible capture, trick success, landing quality, combo length, score, and time-to-failure where applicable.
6. Inspect outliers and replay exact seeds before changing balance.
7. Detect generator exploits, score farming, degenerate strategies, and difficulty spikes.
8. Re-run the same seed set after changes and compare distributions.

## Reporting
Include assumptions, seed range, sample count, metrics, percentiles, failure cases, and known model limitations. Do not call synthetic bots real players or claim that simulated results establish fun.

## Acceptance
Runs are reproducible; metrics are validated against game logic; conclusions are appropriately qualified; human playtests remain part of release QA.
