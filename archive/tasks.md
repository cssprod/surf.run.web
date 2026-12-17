# Surf Run: runner + monetization milestones

Plan: small, playable milestones. Each ends with `npm run check` green and a
commit and push on `claude/great-tesla-qs2k3o` (this branch continues
`claude/lucid-ptolemy-xuine1`, where M1 and M2 landed). The original plan
also republished the public link (artifact slug
`2ff6e529-785f-4c9d-970d-58f4797929e2`, owned by an earlier session; this
session may not be able to publish to it: if refused, say so and skip).

## Constraints (from CLAUDE.md)
- No inline gameplay constants: `sim/data/tuning.json` (key count is pinned in
  `sim/test/contract.test.ts`), `meta/data/*.json`, `web/src/input/defaults.ts`.
- Sim tick files (`step.ts`, `items.ts`, `tricks.ts`, `lateral.ts`, `types.ts`)
  use only Math.floor/abs/min/max/imul. Randomness only via `rng()` in
  `sim/src/hash.ts`.
- Rule change: line in `handoff/sim-spec.md`, then `npm run handoff`; golden
  replays break on purpose. Level change: `levels/overrides.json`,
  `npm run levels`, then `npm run par` and `npm run rivals`.
- Lip rule, coins lead to safety, toasts in the sky.
- Browser tests: start `npx vite --port 5173` in the same shell command as
  `node tools/playtest/sticks-run.mjs` / `crawl.mjs`.

## Milestones
- [x] M1 Tricks named correctly (`c67840c`): spin labels fixed in
  `sim/src/tricks.ts`, `trickName`/`airName`, `#airname` HUD, spec 9.1 tests.
- [x] M2 Feats (`9a17338`): close-call streak, over-hazard, coin run, distance
  milestones (EV flags, SimState, RunSummary fields), `sim/test/feats.test.ts`,
  spec 7.3, par regenerated.
- [x] M3 Endless is the main run with runner pacing.
  DoD: Play on Home starts Endless; Levels shown as "Challenges"; speed curve
  is one tuning table (quick ramp, cap near 3 min); tiered zones with a
  breather after each tube; power-ups every 15-25 s, no repeats, coins lead
  in; 2x score power-up; Head Start > 0; endless sweep checks reaction time
  and power-up spacing over 500 seeds; check green; republished.
  Done: speed table `endlessV0..V4`/`endlessD1..D4` (`endlessCurve` in
  `sim/src/lateral.ts`, 50 m/s at ~38 s, 80 m/s at ~3 min); tiers
  (`tierPool`), breathers and timed power-ups (`breathersAndPowers`) in
  `sim/src/course.ts`; `double` item + `doubleT` + tick step 6.12 (2x points);
  every Endless run opens on a 2 s rocket (`headStartTime` 2, upgrade 3);
  Home Play = Endless after the first run (first run = Sunset Cove), dock
  "Challenges"; 2X HUD chip, prop, icon. Sweep: reaction >= 1 s (min 2.1),
  gaps 15.0-25.0 s, no repeats, breathers clear. Daily fairness now median of
  5 players (early-lapse rate unchanged vs before; median distance rose
  7.8 -> 12.2 km). Career bot presses Play (Endless) after two fails in a row.
  Spec 6.3, 6.12, 7, 11, 12, 13, 14 updated; handoff, rivals, career report
  regenerated.
- [ ] M4 Runner feel and HUD (view only): power-up rings, new-best marker,
  speed lines, feat camera kick/haptics, wipeout -> Save me -> results order.
  DoD: check green, crawl at 4 sizes 0 issues, sticks-run passes, republished.
- [ ] M5 Retention: mission sets raise a permanent multiplier, free season
  track, daily streak, economy test with career bots. DoD: tests, career
  report regenerated, check green, republished.
- [ ] M6 Monetization design only: `docs/economy.md` section 1 rewrite,
  `meta/data/store.json`, `meta/data/ads.json`, offers, ad caps, premium
  track, `grant()`, tests vs NullPayments, handoff store/ads section. No paid
  UI in the web build. DoD: tests, check green, republished.

## Next entry point
M4 (view only, no sim change): power-up rings around the rider
(`web/src/scene/surfer.ts` pose flags, `web/src/scene/index.ts` ~line 414
sets them from `st.foilT/magnetT/nitroT`; add `doubleT`), new-best marker
(Endless best `save.best.endless.dist` drawn as a gate in the scene), speed
lines (`web/src/scene/camera.ts` / `index.ts` ~line 451 uses `t.speedCap`;
Endless top is now `endlessV4`), feat camera kick and haptics on
`EV.NEAR/OVER/COIN_RUN/MILESTONE` (`web/src/app/fx.ts`, `haptics.ts`), and
the wipeout -> Save me -> results order (`web/src/app/screens/wipeout.ts`,
`results.ts`, `run.ts`). Verify: `npm run check`, crawl at 4 sizes
(`npx vite --port 5173` + `node tools/playtest/crawl.mjs` in one command),
`node tools/playtest/sticks-run.mjs`.

## Notes for later milestones
- Full `npx vitest run` takes ~4 min; the slow files are the sweep (Daily
  fairness ~2.5 min), levels (par, rivals), career and property.
- A replay or tuning object missing the Endless keys makes `endlessAhead`
  throw (it used to hang): regenerate replays with `npm run handoff`.
- `npm run rivals` takes ~4 min; `CAREER_WRITE=1 npx vitest run
  sim/test/career.test.ts` rewrites `docs/career.txt`.
