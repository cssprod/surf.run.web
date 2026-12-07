# Beta findings

**No beta has been run yet.** This file is the template for the Phase 3
summary; the sections below hold only what is known from development. Fill it
in from `tools/beta-report.mjs` output and the survey before the package is
marked FROZEN.

## Gate results (to fill in)
| Measure | Target | Round 1 | Round 2 |
| --- | --- | --- | --- |
| First-try completion, Sunset Cove | 60 to 80% |  |  |
| First-try completion, Arctic Fjord | 25 to 40% |  |  |
| Largest single-chunk share of wipeouts, per level | under the agreed ceiling |  |  |
| Runs before the first new board | 3 to 5 |  |  |
| Next-day return |  |  |  |
| Would install on phone (yes / maybe / no) |  |  |  |

## What was changed and why (development, before any tester)
| Change | Why |
| --- | --- |
| Backflip is on carve-down in the air, not carve-up | Players hold carve-up through a lip launch; a flip there would wipe out beginners |
| Speeds are offsets from the chunk's wave speed | Lets chunks set their own wave speed without retuning the surfer |
| Jet ski period 3.2 s to 4.5 s, surfer 5 s to 7 s | A scripted player could not dodge the faster versions |
| Gusts and lightning are placed by distance, not on a timer | Keeps replays exact and lets the level editor place them |
| High line raises cruise speed; riding within 6 m of the foam scores | Gives the high line and the stall a reason to exist ("risk lines pay") |

## Untested by people
Carving feel (Phase 1 gate), the Sunset Cove tutorial (Phase 2 gate), touch
controls on a real phone, frame rate on a mid-range phone, audio, and every
difficulty and economy number.

## Known balance risk to check first
A scripted player that jumps off the lip non-stop holding one grab scores about
60,000 on Sunset Cove (golden replay `tricks-level2`), against about 1,000 for
riding it without tricks. Because player level comes from lifetime score, that
one run passes level 5 and unlocks every trick. Whether real players can chain
like this is a beta question; if they can, lower `comboMax` or
`grabScorePerSec`, or raise `xpPerLevel`.

## Top complaints (to fill in)

## What was cut (to fill in)
Decision 7 stands unless the beta says otherwise: campaign of 5 biomes plus
Endless at launch; Lava Tubes is built and playable but ships as the first
post-launch update.
