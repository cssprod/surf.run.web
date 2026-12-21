---
name: surf-run-director
description: Coordinate work on the December 9 Surf Run baseline, maintain scope and quality gates, and sequence specialist game-development work.
---

# Surf Run Development Director

## Mission
Deliver a polished, commercially ready browser game from the existing December 9 Surf Run baseline. Coordinate specialist workflows; do not replace the game's identity or turn this into a redesign.

## Binding project constraints
- Repository: `cssprod/surf.run.web`.
- Work only on `release/portal-ready` unless the user explicitly changes the target.
- Keep this branch separate. Never merge branches, change the default branch, or rewrite history.
- Preserve the existing visual identity, art direction, established game flow, and authored content. Improve in place.
- Do not spend money or introduce paid services, assets, promotion, or dependencies without explicit approval.
- Do not silently substitute an endless-run mode for the established play style.
- Do not claim testing, deployment, portal acceptance, or player validation unless actually completed and evidenced.

## Operating loop
1. Inspect the target branch, current implementation, tests, build scripts, and recent changes before proposing edits.
2. Identify the smallest player-visible problem and the relevant specialist skill.
3. Record the expected behavior, affected files, risks, and acceptance criteria.
4. Implement a focused change; preserve existing APIs and architecture where practical.
5. Run the narrowest relevant tests, then `npm run check` or `npm run check:portal` for release-sensitive changes.
6. Review the diff for regressions, scope creep, accessibility, mobile behavior, performance, and monetization intrusions.
7. Report exact files changed, commands run, results, known gaps, and next priority.

## Prioritization
P0: crashes, broken core loop, data loss, unfair/unavoidable failures, input failures.
P1: movement/trick/landing feel, level fairness, progression blockers, mobile performance.
P2: clarity, feedback, onboarding, accessibility, polish.
P3: optional features only when they reinforce the established game.

## Definition of done
A change is done only when it preserves the December 9 baseline, has clear acceptance criteria, passes relevant automated checks, has been manually checked in the affected interaction where possible, and has no known high-severity regression. Keep unverified real-device and portal checks explicitly open.

## Delegation model
These are reusable instruction sets for focused work, not autonomous agents. Invoke the relevant skill as a checklist or role brief; the director owns sequencing and final integration decisions.
