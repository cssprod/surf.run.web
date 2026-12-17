# Closed beta plan (Phase 3)

The build tracks play locally and testers send the data back; the hosted page
cannot upload anything by itself.

## What testers do
1. Open the link, enter a tester name in Settings.
2. Play the campaign in order; Endless and the Daily Challenge open after the
   first run. No instructions beyond what the game shows (the tutorial and
   the warning chips). Note which controls you used (touch, tilt, keyboard,
   gamepad).
3. When done (and again the next day if they come back): Settings > Export
   beta data > Copy and download, and send the text or file back.
4. Answer the survey below.

## Round 1 (2 weeks, 15 to 30 invited testers, private link)
Goal: find confusion and blockers. Watch at least 5 people play Sunset Cove
without helping. Fix the top 10 issues, then re-share the link.

## Round 2 (2 to 3 weeks, 50 to 150 testers)
Goal: tune from data. Collect exports into a folder and run
`node tools/beta-report.mjs exports/*.json`. It prints, per level: first-try
and overall completion, quits, wipeout share by chunk and by cause, coins per
run; for Endless and the Daily Challenge: runs, median distance, how runs
ended; and overall: next-day returns, session length and runs per session,
controls used, revives, and runs before the first new board (both when it was
bought and when the wallet first held its price). Fewer than 50 runs on a
level is flagged as too thin to tune. Editor levels are ignored.

## Tuning-freeze gate
| Measure | Target |
| --- | --- |
| First-try completion, Sunset Cove | 60 to 80% |
| First-try completion, falling per level to Arctic Fjord | 25 to 40% at the last level |
| Any single chunk's share of a level's wipeouts | agree a ceiling before round 2 (suggest 35%) |
| Runs before the first new board (Shortboard, 500 coins) | 2 to 5 (the simulated players of `meta/test/economy.test.ts` reach it after 1 to 6) |
| Required tube loops (Hurricane Alley, Arctic Fjord, Lava Tubes) | no single tube above the agreed wipeout ceiling |
| Launch scope | confirm 5 biomes + Endless + Daily Challenge; Lava Tubes unlocks after the campaign |

Changes go into `sim/data/tuning.json`, `boards.json`, `tricks.json`,
`upgrades.json`, `meta/data/*.json` and `levels/overrides.json` (then
`npm run levels`, `npm run par` and `npm run rivals`) only, so the frozen files
are the launch tuning (`docs/ROADMAP.md` Phase 10). Then run
`npm run handoff -- --frozen` so the golden replays match the launch build.

## Survey (after each round)
1. What felt unfair, and where?
2. Which biome was the best, and which the worst?
3. Was anything confusing the first time you saw it?
4. Did you use tricks? Which ones? Did you loop the tubes?
5. Would you install this on your phone? (yes / maybe / no) Why?
6. Device and browser you played on.

## Events recorded
Kept in the browser only (`web/src/track.ts`, at most 4,000 events):
`session_start` (browser, window size), `session_end` (seconds, runs),
`control` (touch, tilt, keyboard or gamepad, when it changes, with the scheme picked in Settings: sticks, touch or tilt), `run_start`
(level, mode, board, player level, seed, upgrade kit), `run_end` (level, mode,
done, first try, cause, distance, chunk, score, coins, wallet, best combo,
board, seed, seconds), `run_quit` (level, mode, distance, chunk), `run_left` (the page closed mid-run: level, mode, distance, chunk), `revive`
(free or paid, level, distance), `purchase` and `upgrade` (item, price,
wallet), `levelup`, `mission_done`, `star`, `medal`, `daily_claim` (coins,
gems), `save_newer` (a save from a newer build was found and not
overwritten).
