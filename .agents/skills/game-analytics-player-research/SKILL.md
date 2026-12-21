---
name: game-analytics-player-research
description: Define privacy-conscious Surf Run gameplay metrics, analyze feedback, research competitors, and turn evidence into prioritized improvements.
---

# Game Analytics & Player Research

## Scope
Player funnel, session quality, difficulty, feature use, performance, player feedback, competitor analysis, review mining, and hypothesis validation.

## Workflow
1. Form a specific question before collecting data.
2. Prefer local aggregate counters and opt-in, privacy-minimizing telemetry; do not collect personal data unnecessarily.
3. Define events with stable names, clear semantics, and versioned schemas.
4. Analyze distributions and cohorts; avoid conclusions from tiny or biased samples.
5. Pair quantitative evidence with qualitative feedback and observed playtests.
6. Research comparable browser runners, arcade sports, and surfing games for patterns—not to copy their identity.
7. Review negative feedback for recurring issues: controls, unfairness, unclear goals, ads, performance, and progression friction.
8. Convert findings into testable hypotheses with expected outcomes and a rollback criterion.

## Research checklist
- What is the player trying to accomplish?
- What causes failure, confusion, boredom, or delight?
- Which device/browser and game version were involved?
- Is the issue repeated across independent players?
- What evidence would disprove the proposed fix?
- Does the recommendation preserve Surf Run's existing identity?

## Privacy and ethics
Do not introduce invasive tracking, fingerprinting, or collection of sensitive personal information. Do not ship analytics SDKs or external services without explicit approval.

## Acceptance
Every recommendation distinguishes observed evidence from inference; metrics are privacy-conscious; decisions are traceable to a testable hypothesis.
