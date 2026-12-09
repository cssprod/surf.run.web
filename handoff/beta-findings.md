# Beta findings

**No beta has been run yet, and neither has any play-test.** This file is the
template for the Phase 3 summary; the sections below hold only what is known
from development and from scripted bots. Fill it in from
`tools/beta-report.mjs` output and the survey (procedure: `docs/beta-plan.md`
in the web repo) before the package is marked FROZEN.

## Gate results (to fill in)
| Measure | Target | Round 1 | Round 2 |
| --- | --- | --- | --- |
| First-try completion, Sunset Cove | 60 to 80% |  |  |
| First-try completion, Arctic Fjord | 25 to 40% |  |  |
| Largest single-chunk share of wipeouts, per level | under the agreed ceiling |  |  |
| Runs before the first new board (Shortboard, 500 coins) | 2 to 5 |  |  |
| Next-day return |  |  |  |
| Would install on phone (yes / maybe / no) |  |  |  |

## What changed in the remodel and why (development, before any tester)
| Change | Why |
| --- | --- |
| Open channel between two rideable waves, steering by sideways position | The owner's reference image; both crests are launch lips |
| Speed rises with distance only, never with score | One fair pace per spot of a level, the same for every board |
| Tubes need a full loop where the old level had a close-out (some biomes) | A clear question told 3 s ahead; tubes are clear water so the loop is fair |
| Crouch is a hold with a timed duck | A crouch left on all run used to make sharks and jellyfish harmless |
| The spin has a guard: holding the spin to landing never stumbles | Over-held spins were the most likely beginner wipeout |
| One control cluster (power pad + GRAB) on one side; hold to crouch and charge, swipe up to jump; spins drawn as circles, flips as a held push (input v4: `spin`, `flip`, `grab`, jump charge) | Owner's first phone play-test: buttons on both sides felt wrong; asked for a power bar and drawn tricks |
| Wall rows, sharks that leap up the walls, bots that must fail on any fixed line | A high line on a wall must not be a free pass |
| Par from bot runs in `levels/par.json` | No hand-set scores; re-run after any level or tuning change |

## Untested by people
Steering feel on touch, tilt, keyboard and gamepad (Phase 1 gate), the Sunset
Cove tutorial and the first-session flow (Phase 2 gate), tube loops at speed,
frame rate on a mid-range phone, audio and vibration, and every difficulty and
economy number.

## Known risks to check first (from bots, not people)
- First board: the simulated players of `meta/test/economy.test.ts` reach the
  Shortboard after 1 to 6 runs, not the 2 to 5 of the design (pending tuning).
- Trick scores: the trick bot scores about twice the clean bot on most levels
  (Lava Tubes 15,665 against 6,710 in the golden replays). Player level comes
  from lifetime score, so tricks unlock faster for players who chain them.
  If real players do the same, raise `xpPerLevel` or lower `comboMax`.
- Endless pace: the stretch rule bounds the pace to about 1.3 times the
  authored one at 80 m/s; whether that is readable on a phone is untested.

## Top complaints (to fill in)

## What was cut (to fill in)
Lava Tubes is built and playable; it unlocks after the campaign and appears in
Endless and the Daily Challenge from the fourth biome section.
