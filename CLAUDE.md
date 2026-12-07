# Surf Run (web build)

Barrel-surfing arcade game. This repo is the web stage (Phases 0-3) of the
"Surf Run: Concept to Release Plan"; a Unity port follows and must replay
recorded web runs exactly.

## Layout
- `sim/` pure gameplay logic. No DOM, Three.js, `Date`, `Math.random` or
  `performance` here (its tsconfig has no DOM lib). Fixed 60 Hz `step()`,
  state is `s` (distance), `v` (speed), `theta` (angle around barrel, deg).
- `sim/data/tuning.json` every gameplay number lives here, never inline.
- `levels/*.json` chunk lists; `boards.json`, `tricks.json` come in Phase 3.
- `web/` Three.js view, input, UI. Imports the sim as `@sim`.

## Commands
- `npm run check` typecheck + tests + production build (run before commit)
- `npm test` sim unit tests (vitest) · `npm run dev` Vite dev server

## Rules
- New mechanics: rule in `sim/` with a test, constants in `tuning.json`,
  visual in `web/`. Randomness must come from a seeded RNG in sim state.
- Phase gates in the plan are hard: no content before the Phase 1 feel gate.

## Phase 1 state
- Movement model and tick order: `sim/src/index.ts` (`step`). Replays:
  `sim/src/replay.ts`; always `quantize()` input before `step()`.
- Web: `view.ts` (render only), `input.ts`, `panel.ts` (live tuning, key `` ` ``),
  `main.ts` (run flow, HUD). Test level: `levels/greybox.json`.
- Feel changes found in the panel must be copied back into `tuning.json`.
