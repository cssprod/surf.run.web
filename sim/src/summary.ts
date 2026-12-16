// Score and run summary (sim-spec sections 9.3 and 9.5).
import type { Course, RunMode, RunSummary, SimState, Tuning } from './types';

/** `floor(st.s) + coinScore * st.coins + floor(st.points)` */
export function score(st: SimState, t: Tuning): number {
  return Math.floor(st.s) + t.coinScore * st.coins + Math.floor(st.points);
}

/** The only object the meta-game reads from a run. `dist` is whole metres, `floor(s)`. */
export function summarize(st: SimState, c: Course, t: Tuning, mode: RunMode, seed?: number): RunSummary {
  const hz = t.tickHz;
  const out: RunSummary = {
    level: c.id, mode, finished: st.mode === 'done', cause: st.cause,
    ticks: st.tick, seconds: st.tick / hz, dist: Math.floor(st.s), score: score(st, t), par: c.par,
    coins: st.coins, coinsPlaced: c.coinsPlaced, gems: st.gems, gemMask: st.gemMask, bestCombo: st.bestCombo,
    airs: st.nAirs, tricks: st.nTricks, spins: st.nSpins, spins720: st.n720, flips: st.nFlips, grabs: st.nGrabs,
    bestTrick: st.bestTrick,
    loops: st.nLoops, bestTubeLoops: st.bestTubeLoops, tubes: st.nTubes, perfects: st.nPerfect, nearMisses: st.nNear,
    smashes: st.nSmash,
    dodges: st.nDodge, ducks: st.nDuck, stumbles: st.nStumble, shieldsUsed: st.nShield, ramps: st.nRamp,
    lipLeft: st.nLipL, lipRight: st.nLipR,
    airSeconds: st.airTicks / hz, wallSeconds: st.wallTicks / hz, topSpeed: st.topSpeed, revives: st.revives,
    bestNearStreak: st.bestNear, overs: st.nOver, coinRuns: st.nCoinRuns, milestones: st.nMilestone,
    hitless: st.nStumble === 0 && st.nShield === 0 && st.revives === 0,
  };
  if (seed !== undefined) out.seed = seed;
  return out;
}
