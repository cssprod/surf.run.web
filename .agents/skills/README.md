# Surf Run Game Development Skill Pack

Reusable Agent Skills for the December 9 Surf Run baseline in `cssprod/surf.run.web`.

## Use
Read [the development director](surf-run-director/SKILL.md) first. Then load the specialist skill relevant to the task. Skills are focused instruction sets and repeatable workflows—not separate autonomous agents.

## Skill directory

| Skill | Focus |
|---|---|
| [Development Director](surf-run-director/SKILL.md) | Scope, sequencing, project guardrails, definition of done |
| [Game Feel & Gameplay Engineering](game-feel-gameplay-engineering/SKILL.md) | Physics, tricks, jumps, landings, collisions, camera |
| [Mobile & Browser Input Engineering](mobile-browser-input-engineering/SKILL.md) | Touch, keyboard, mouse, controller, viewport |
| [Procedural Level Design & Balancing](procedural-level-design-balancing/SKILL.md) | Obstacles, collectibles, power-ups, difficulty, biomes |
| [Game UI/UX & Player Psychology](game-ui-ux-player-psychology/SKILL.md) | Menus, HUD, onboarding, progression clarity |
| [Animation, VFX & Audio](game-animation-vfx-audio/SKILL.md) | Tricks, landing rewards, effects, sound |
| [Web Game Performance Engineering](web-game-performance-engineering/SKILL.md) | Three.js, frame pacing, memory, asset loading |
| [Automated Gameplay Testing & QA](automated-gameplay-testing-qa/SKILL.md) | Regression tests, bots, seeded scenarios, release QA |
| [Game Economy & Progression](game-economy-progression-design/SKILL.md) | Currency, shop, unlocks, cosmetic value |
| [Retention & Live Operations](retention-live-ops-design/SKILL.md) | Mastery, challenges, ethical replay loops |
| [Game Analytics & Player Research](game-analytics-player-research/SKILL.md) | Feedback, metrics, competitor research |
| [Responsible Monetization & Ads](monetization-responsible-ads/SKILL.md) | Portal SDKs, ad lifecycle, player trust |
| [Portal Release Engineering](portal-release-engineering/SKILL.md) | Build, compatibility, deployment, submission |
| [Gameplay Simulation & Balance Research](procedural-gameplay-simulation/SKILL.md) | Bot policies, fairness, score and difficulty modelling |

## Research and validation checklist
- [ ] Inspect the actual current implementation before recommending changes.
- [ ] Compare relevant runner, arcade sports, and surfing games for interaction patterns; do not copy their art direction.
- [ ] Review player feedback for recurring complaints and positive differentiators.
- [ ] Test movement and input on desktop and touch devices.
- [ ] Validate generated sequences with reproducible seeds and simulated policies.
- [ ] Check trick/landing scoring for exploits and meaningful skill expression.
- [ ] Review shop and progression pacing with transparent economy calculations.
- [ ] Audit HUD, menus, onboarding, readability, accessibility, and navigation.
- [ ] Profile low-end mobile performance and long-session memory.
- [ ] Verify ads only at safe transition points and never during active gameplay.
- [ ] Recheck current official portal SDK/submission requirements before release.
- [ ] Record automated results separately from real-device and human playtest results.

## Repository guardrails
Work on `release/portal-ready` for this release track. Do not merge branches, redesign the game, add paid services/assets, or claim unverified QA. The portal commands currently defined in `package.json` are `npm run build:portal` and `npm run check:portal`.
