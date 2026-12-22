# Closed beta plan (Phase 3)

The build tracks play locally and testers send the data back; the hosted page
cannot upload anything by itself. Building, hosting, the tester message with
its privacy notice, export naming and the per-round checklists are in
[beta-build.md](beta-build.md).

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
Goal: tune from data. Collect exports into one folder per round
(`exports/round1/`, `exports/round2/`) and run
`node tools/beta-report.mjs exports/round2/*.json`. It prints, per level: first-try
and overall completion, wipeout share by chunk and by cause, coins per run;
overall: next-day returns, session length, runs before the first board; and
PASS / FAIL for each gate row below. Fewer than 50 runs on a level is flagged
as too thin to tune. Verdicts compare the whole-percent value shown. Thin levels
do not decide the chunk-ceiling row; if every level is thin it says THIN.

For the handoff, `node tools/beta-findings.mjs exports/round1 exports/round2 --write`
writes the same numbers, round by round, into a marked generated block in
`handoff/beta-findings.md` (gate table with verdicts, per-level completion,
wipeouts and coins, economy) and adds a hand-written tuning-change table once.
Text outside the markers is never touched and re-running is a no-op. Then run
`npm run handoff`, because the manifest hashes that file.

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

The targets above are also in `TARGETS` in `tools/beta-lib.mjs`; change both
together (the chunk ceiling can be passed as `--chunk-ceiling <pct>`).
Launch scope and the survey rows are decided by people and filled in by hand.

## Freeze dry run
`npm run handoff:dry-run` builds a provisional and a FROZEN package into a
temp folder (never `handoff/`) and checks that the frozen one differs only in
the `MANIFEST.json` status, that both match their hashes, and that the Unity
repo's `tools/sync-handoff.sh --verify --frozen` accepts it (the real script,
copied next to the temp package; needs `../surf_run_android`). It also
reports whether `handoff/beta-findings.md` is ready: `npm run handoff -- --frozen`
refuses while the file still says "No beta has been run yet", has "(to fill in)"
sections, or has no generated block with testers. `npm run handoff -- --out <dir>`
writes a package elsewhere. `sim/test/handoff-frozen.test.ts` runs the same
checks in `npm test`.

## Survey (after each round)
1. What felt unfair, and where?
2. Which biome was the best, and which the worst?
3. Was anything confusing the first time you saw it?
4. Did you use tricks? Which ones?
5. Would you install this on your phone? (yes / maybe / no) Why?
6. Device and browser you played on.

## Events recorded
`session_start`, `session_end` (seconds, runs), `run_start` (level, board,
player level, seed), `run_end` (level, done, first try, cause, distance, chunk,
score, coins, wallet, best combo, board, seconds), `run_quit`, `purchase`
(item, price, wallet).
