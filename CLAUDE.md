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
- `sim/src/replay.ts` input recording; always `quantize()` before `step()`.
- `web/` view.ts (render only, pooled meshes), input.ts, audio.ts (synth),
  panel.ts (live tuning, key `` ` ``), main.ts (screens, HUD, save),
  editor.ts + editor.html (level editor; saves to localStorage `surfrun.custom`).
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
Phases 0-2 built. Phase 1 and 2 human play-test gates have not been run.
