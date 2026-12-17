# Surf Run (web build)

Barrel-surfing arcade game in the Tube Rider way: an open channel between two
rideable waves, tubes to loop, ramps, sharks. **The web game is the product**:
it launches on CrazyGames, then Poki, then our own site as a PWA. The plan is
`docs/ROADMAP.md` (Phases 5 to 12). The Unity port is shelved. The rules are
`handoff/sim-spec.md`.

## Layout
- `sim/` pure gameplay logic. No DOM, Three.js, `Date`, `Math.random` or
  `performance` (its tsconfig has no DOM lib); `step` calls no sin, cos, sqrt
  or pow (a test greps for them). Fixed 60 Hz `step()` in `sim/src/step.ts`,
  whose numbered sections 6.1 to 6.11 are the tick order Unity copies. Other
  files: `types.ts`, `course.ts` (compile, Endless), `items.ts`, `tricks.ts`,
  `loadout.ts`, `summary.ts`, `replay.ts`, `hash.ts`, `section.ts` (drawing
  shape, the only sin/cos), re-exported by `index.ts`. `lateral.ts` is the one
  copy of the sideways arithmetic: step, the view, the tools, the bots and the
  input layer all import it, nothing re-implements it.
- `sim/data/tuning.json` every gameplay number (absolute m/s; level lengths and
  wave speeds are scaled by `lengthScale` and `speedScale`); `tricks.json`
  trick names, scores and unlock levels; `boards.json` prices and turn, land,
  pop multipliers; `upgrades.json` upgrades that change tuning keys
  (`applyLoadout`). Never inline a constant.
- `levels/*.json` format 2 (sim-spec 4.1): chunks with `length`, `waveSpeed`,
  optional `radius`, `closeOut` (a tube span) and `tubeLoops`; `items` at
  `(s, x)` with `x` from -1 (left lip) to 1 (right lip). Written by
  `tools/migrate-levels.ts` (`npm run levels`) from the frozen originals in
  `levels/legacy/` plus `levels/overrides.json`; never edit them by hand.
  `exceptions.json` is generated, `par.json` is par from bot runs. The
  migrate test proves every original item is still there. The first three
  levels are `single` in the tool's plan: one line of coins at a time (lint
  rule `lines`); two lines side by side start at Hurricane Alley. `levels/index.ts`
  registry: `CAMPAIGN` (5 biomes, in unlock order), `BONUS` (Lava Tubes),
  `ALL_LEVELS` (the Endless and Daily pool), `PAR`.
- Item ids and rules: `touch()` in `sim/src/items.ts` (sim-spec 7): pickups,
  hazards (rock, coral = buoy, kelp = crate, ice, surfer, jetski = shark fin,
  leaping when `leap`, jelly), biome rules (gust, berg, bolt, vent), `ramp`.
  Hazards inside a tube span are `sub`: harmless, drawn outside the wall.
- `meta/` the meta-game, pure TypeScript (`docs/economy.md`): save and
  migrate, catalogue and shop, settle a run, stars, xp, missions, daily gift
  and Daily Challenge, achievements, leaderboards with CPU rivals
  (`meta/data/rivals.json` from real bot runs). It reads only `RunSummary`.
- `web/src/scene/` the 3D view (render only, pooled): `index.ts` Scene,
  `profile.ts` wraps the sim's `crossSection` and is the only place positions
  are computed, `water.ts`, `tube.ts`, `wake.ts`, `spray.ts`, `camera.ts`,
  `quality.ts` (frame-time governor), `surfer.ts`, `props.ts` (one model per
  item id; contract in `props-base.ts`), `sky.ts` + `backdrop-*.ts` horizons,
  `themes.ts` colours per biome, `sprites.ts` the owner's painted sheets in
  `web/public/art/*.webp`, `build.ts` geometry helpers.
- `web/src/input/` three touch schemes (Settings > Controls): Touch, the
  default (steering zone beside the power pad, the pad, GRAB, drawn spins and
  pushed flips: the surf controls); Sticks (`sticks.ts`: a floating steer
  stick and a trick stick, no buttons, after skate.run.web; it was the default
  until the owner found it made the game play like the skate game); Tilt. Also keys, gamepad and the
  hold-line assist; reaches the sim only as an `Input`. Numbers in
  `defaults.ts`. `web/test/sticks.test.ts` plays every level with two thumbs;
  `tools/playtest/sticks-run.mjs` checks Sticks in a browser.
- `web/src/main.ts` boot; `web/src/app/` run loop (`run.ts`, `runplan.ts`;
  frames draw between the last two ticks, `interp.ts`, view only),
  HUD, toasts, chips, prompts, fx (events to sound and vibration), router,
  store, and `screens/` (loading, home, levels, today, shop, ranks, settings,
  pause, wipeout, results). `audio.ts` (synth), `haptics.ts`, `ui.ts` +
  `web/ui.css` interface kit, `web/style.css` game layout.
- Developer tools, not linked from the game: `web/editor.html` level editor
  (format 2, loads legacy files, saves to localStorage `surfrun.custom`; the
  game lists it as "(editor)" and pays nothing); `lab2.html` run view
  (`?section=tube&k=0.5`); `lab3.html` poses, models and horizons
  (`?prop=rock`, `?backdrop=Arctic%20Fjord`); `panel.ts` tuning panel (key
  `` ` ``), every key of `tuning.json`. `window.__surf` exposes state for
  browser play-tests.
- `tools/bots.ts` scripted players (clean, trick, show-off, idle, line, yo-yo,
  loop). `sim/test/controls.test.ts` runs the show-off bot and a random masher
  over every level; `sim/test/handling.test.ts` is the steering bench;
  `web/test/finger-bot.test.ts` plays whole levels through the real `Controls`
  with synthetic fingers. `tools/playtest/*.mjs` drive a real browser by touch
  (needs `npm run dev` and Playwright; not part of `npm test`): `touch-run`,
  `sound` (volume sliders), `export` (beta export). `career.ts` career bots
  live through the real meta-game day by day (`sim/test/career.test.ts`,
  report `docs/career.txt`). `hotspots.ts` a coin-following, late-reacting
  player that counts wipeouts per metre (where humans will wipe).
  `playtest/crawl.mjs` taps every screen at four sizes; `playtest/motion.mjs`
  measures drawn motion per frame (judder) and saves a contact sheet.
  `web/test/thumbs.test.ts` success rate of each air trick by touch;
  `meta/test/save-fuzz.test.ts` damaged saves; `sim/test/endless-sweep.test.ts`
  Endless quiet stretches and Daily fairness. `docs/bot-plan.md` is
  the bug-hunt plan. Also `par.ts`, `rivals.ts`, `level-lint.ts`; `probes.ts` rule-probe levels for
  the golden replays.
- `web/src/platform/` the portal adapter (Phase 5): `types.ts` the one
  interface (lifecycle, loading, happy moment, rewarded ads, analytics, error
  reports, payments), `none.ts` (default), `crazygames.ts` (SDK v3, loaded only
  there), `index.ts` picks it (`?platform=`, `VITE_PLATFORM`, the host) and
  `Lifecycle` keeps gameplay start and stop paired (the loop says only whether
  a run is moving), `errors.ts` scrubbed, rate-limited error reports.
  `tools/playtest/portal-run.mjs` checks the pairing in a browser with a stub
  SDK; `tools/size-report.mjs` (end of `npm run check`) fails the build above
  3 MB first playable or 5 MB total.
- `web/src/track.ts` local beta event log; `tools/beta-report.mjs` turns
  exports into the Phase 3 gate numbers. `docs/beta-plan.md` is the procedure.
- `handoff/` Phase 4 package for the Unity port, **shelved**. Kept because
  `sim/test/golden.test.ts` replays its golden files (determinism guard for
  verified leaderboards). `sim-spec.md`, `README.md` and `beta-findings.md`
  are hand-written; the rest is generated by `npm run handoff`
  (`tools/handoff-gen.ts`).
- `docs/ROADMAP.md` the release plan. `docs/ART_DIRECTION.md` the cartoon
  look (the realistic part below it is superseded). `docs/economy.md` economy design (section 14: the Phase 8 real-money
  layer, not built). One hero for now: the owner's painted boy, one picture per pose cut from `art-src/hero-poses.jpg` by `tools/cut-hero.py`, standing on the 3D board in `web/src/scene/surfer.ts` (`HERO.model` shows the code-built 3D boy).
- `archive/rider-creator/` the shelved rider creator, as a patch (not built
  or tested). `tasks.md` is the old milestone list, folded into the roadmap.

## Commands
- `npm run check` typecheck + tests + production build (run before commit)
- `npm test` unit tests (vitest), incl. bots that must finish each level and
  the golden replays
- `npm run dev` Vite dev server
- `npm run levels` rewrite `levels/*.json` from `levels/legacy/` and overrides
- `npm run par` / `npm run rivals` rewrite `levels/par.json` /
  `meta/data/rivals.json` from bot runs
- `npm run handoff` regenerate `handoff/` (shelved package; keeps the golden
  replays current; add `-- --frozen` after the tuning freeze)

## Rules
- A lip air always travels down the face (`lipDropSpeed`, sim-spec 6.4) and
  the lip launches once per trip up the face (`lipArmed`, `lipRearmFrac`,
  6.5): no rule or tuning change may let the rider stay at the top doing
  tricks, or finish a level after the first by holding one side (the
  `levels` test tries every board).
- Coins lead to safety: no coin line leads into a hard hazard (generator step
  `unlure`, lint rule `lure`) and coins lead onto each ramp (`rampLeadIn`).
  Toasts and chips sit in the sky, never over the water ahead.
- New mechanics: rule in `sim/` with a test and a line in `sim-spec.md`,
  constants in `tuning.json`, visual in `web/src/scene/`. Any randomness must
  come from a seeded RNG (`sim/src/hash.ts`).
- A level change goes through `levels/overrides.json` and `npm run levels`;
  the `levels` tests must still prove it finishable, not trivial, and
  replayable. Then re-run `npm run par` and `npm run rivals`.
- Feel changes found in the tuning panel must be copied back to `tuning.json`.
- Any change to sim rules, tuning, tricks, boards, upgrades or levels breaks
  `sim/test/golden.test.ts` on purpose: update `handoff/sim-spec.md` if a rule
  changed, then run `npm run handoff` and commit the regenerated package.

## Status
Phases 0-3 are built, and Phase 4 (handoff) is shelved. **Next: Phase 5,
release foundation** (`docs/ROADMAP.md`, "First 6 weeks"). The remodel is
built: sim, levels, view, controls, meta-game, shell and tools. Not done, because they need people: the Phase 1 and
2 play-test gates, both beta rounds, the tuning freeze, and the owner's eye on
the art. Every number is a starting value. The handoff package is therefore
PROVISIONAL (see `handoff/MANIFEST.json`); regenerate it with `--frozen` after
the freeze and fill in `handoff/beta-findings.md`.
