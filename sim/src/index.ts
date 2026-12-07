// Engine-agnostic gameplay simulation. No rendering, DOM or timing calls in
// this folder: the Unity build ports it to C# and replays recorded inputs.
import defaultTuning from '../data/tuning.json';

export type Tuning = typeof defaultTuning;
export const DEFAULT_TUNING: Tuning = defaultTuning;

/** One tick of player input. Recorded per tick for exact replays. */
export interface Input {
  /** -1 (drop to trough) .. 1 (carve up the wall) */
  carve: number;
  stall: boolean;
}

export interface SimState {
  tick: number;
  /** distance along the wave, metres */
  s: number;
  /** forward speed, m/s */
  v: number;
  /** angle around the barrel cross-section, degrees (0 = trough) */
  theta: number;
  /** distance ahead of the foam ball, metres; 0 = wipeout */
  gap: number;
}

export const NO_INPUT: Input = { carve: 0, stall: false };

export function createState(t: Tuning = DEFAULT_TUNING): SimState {
  return { tick: 0, s: 0, v: t.startSpeed, theta: 0, gap: t.startGap };
}

/** Advance one fixed tick. Phase 1 fills in carve, gravity, stall and launch. */
export function step(state: SimState, _input: Input, t: Tuning = DEFAULT_TUNING): SimState {
  const dt = 1 / t.tickHz;
  return {
    ...state,
    tick: state.tick + 1,
    s: state.s + state.v * dt,
    gap: Math.max(0, state.gap + (state.v - t.waveSpeed) * dt),
  };
}
