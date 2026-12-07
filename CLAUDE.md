# Surf Run (web build)

Barrel-surfing arcade game. This repo is the web stage (Phases 0-3) of the
"Surf Run: Concept to Release Plan"; a Unity port follows and must replay
recorded web runs exactly.

## Layout
- `sim/` pure gameplay logic. No DOM, Three.js, `Date`, `Math.random` or
  `performance` here (its tsconfig has no DOM lib). Fixed 60 Hz `step()`;
  the numbered tick order in `sim/src/index.ts` is the spec Unity copies.
- `sim/data/tuning.json` every gameplay number; `tricks.json` trick names
  and scores. Never inline a constant. Speeds are offsets from the chunk's
  wave speed.
- `levels/*.json` one file per level: chunks with `length`, `waveSpeed`,
  optional `radius` and `closeOut`, and `items` at `(s, th)`. Item types and
  rules: `touch()` in the sim; looks: `web/src/items.ts`.
- `levels/index.ts` registry: `CAMPAIGN` (5 biomes, in unlock order), `BONUS`
  (Lava Tubes). Endless: `buildEndless(levels, seed)` in the sim.
- `sim/data/boards.json` board prices and stat multipliers (`applyBoard`).
  Trick unlock levels are in `tricks.json`; the game passes the player level
  as `tuning.trickLevel`.
- Biome rules are items too: gust, berg, bolt, vent, and moving hazards
  ice / jetski / surfer whose angle comes from `itemTheta(item, tick)`.
- `sim/src/replay.ts` input recording; always `quantize()` before `step()`.
- `web/` view.ts (render only, pooled meshes), input.ts, audio.ts (synth),
  panel.ts (live tuning, key `` ` ``), main.ts (screens, HUD, save),
  editor.ts + editor.html (level editor; saves to localStorage `surfrun.custom`).
- `web/src/track.ts` local beta event log; `tools/beta-report.mjs` turns
  exports into the Phase 3 gate numbers. `docs/beta-plan.md` is the procedure.
- `docs/economy.md` economy design. `window.__surf` exposes state for
  browser play-tests.

## Commands
- `npm run check` typecheck + tests + production build (run before commit)
- `npm test` sim unit tests (vitest), incl. bots that must finish each level
- `npm run dev` Vite dev server

## Rules
- New mechanics: rule in `sim/` with a test, constants in `tuning.json`,
  visual in `web/`. Any randomness must come from a seeded RNG in sim state.
- A new level must be added to the `levels` tests so a bot proves it is
  finishable and replays exactly.
- Feel changes found in the tuning panel must be copied back to `tuning.json`.

## Status
Phases 0-3 are built up to the start of the closed beta. Not done, because
they need people: the Phase 1 and 2 play-test gates, both beta rounds, and
the tuning freeze. Phase 4 (handoff package) must wait for the freeze.
