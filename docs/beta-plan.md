# Closed beta plan (Phase 3)

The build tracks play locally and testers send the data back; the hosted page
cannot upload anything by itself.

## What testers do
1. Open the link, enter a tester name in Settings.
2. Play the campaign in order. No instructions beyond what the game shows.
3. When done (and again the next day if they come back): Settings > Export
   beta data > Copy and download, and send the text or file back.
4. Answer the survey below.

## Round 1 (2 weeks, 15 to 30 invited testers, private link)
Goal: find confusion and blockers. Watch at least 5 people play Sunset Cove
without helping. Fix the top 10 issues, then re-share the link.

## Round 2 (2 to 3 weeks, 50 to 150 testers)
Goal: tune from data. Collect exports into a folder and run
`node tools/beta-report.mjs exports/*.json`. It prints, per level: first-try
and overall completion, wipeout share by chunk and by cause, coins per run;
and overall: next-day returns, session length, runs before the first board.
Fewer than 50 runs on a level is flagged as too thin to tune.

## Tuning-freeze gate
| Measure | Target |
| --- | --- |
| First-try completion, Sunset Cove | 60 to 80% |
| First-try completion, falling per level to Arctic Fjord | 25 to 40% at the last level |
| Any single chunk's share of a level's wipeouts | agree a ceiling before round 2 (suggest 35%) |
| Runs before the first new board | 3 to 5 |
| Launch scope (decision 7) | confirm 5 biomes + Endless, Lava Tubes post-launch |

Changes go into `sim/data/tuning.json`, `boards.json`, `tricks.json` and
`levels/*.json` only, so the frozen files are the Phase 4 handoff.

## Survey (after each round)
1. What felt unfair, and where?
2. Which biome was the best, and which the worst?
3. Was anything confusing the first time you saw it?
4. Did you use tricks? Which ones?
5. Would you install this on your phone? (yes / maybe / no) Why?
6. Device and browser you played on.
7. (Economy preview) Did any ad offer feel pushy, or come at a bad moment?
8. (Economy preview) Which purchase would you actually pay for, and at what price?

## Events recorded
`session_start`, `session_end` (seconds, runs), `run_start` (level, board,
player level, seed), `run_end` (level, done, first try, cause, distance, chunk,
score, coins, wallet, best combo, board, seconds), `run_quit`, `purchase`
(item, price, wallet).
