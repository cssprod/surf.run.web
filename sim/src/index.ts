// Engine-agnostic gameplay simulation. No rendering, DOM, clock or random
// calls in this folder: the Unity build ports it to C# and proves parity by
// replaying recorded inputs. Tick order below is the spec; keep it in sync
// with docs if it changes.
import defaultTuning from '../data/tuning.json';

export type Tuning = typeof defaultTuning;
export const DEFAULT_TUNING: Tuning = defaultTuning;

/** One tick of player input. Quantize (see replay.ts) before stepping. */
export interface Input {
  /** ride: -1 (drop to trough) .. 1 (carve up the wall) */
  carve: number;
  stall: boolean;
  /** air: -1 / 0 / 1 */
  spin: number;
  grab: boolean;
}
export const NO_INPUT: Input = { carve: 0, stall: false, spin: 0, grab: false };

export type Mode = 'ride' | 'air' | 'wiped';
export type WipeCause = '' | 'foam' | 'landing' | 'rock';
export type SimEvent = '' | 'launch' | 'land' | 'wipe';

export interface Rock {
  s: number;
  theta: number;
}
/** Phase 1 test level: rocks repeat every loopLength metres. */
export interface Level {
  id: string;
  loopLength: number;
  rocks: Rock[];
}
export const EMPTY_LEVEL: Level = { id: 'empty', loopLength: 1000, rocks: [] };

export interface SimState {
  tick: number;
  mode: Mode;
  cause: WipeCause;
  /** what happened on this tick, for view and audio */
  event: SimEvent;
  /** distance along the wave, metres */
  s: number;
  /** forward speed, m/s */
  v: number;
  /** angle around the barrel cross-section, degrees (0 = trough) */
  theta: number;
  /** distance ahead of the foam ball, metres; 0 = wipeout */
  gap: number;
  /** air: height off the wave face (m) and its rate (m/s) */
  airH: number;
  airVy: number;
  /** air: board rotation since launch, degrees */
  spin: number;
  grabTicks: number;
  /** trick and barrel-bonus points (distance is added by score()) */
  points: number;
  /** points awarded by the most recent landing */
  lastTrick: number;
}

export function createState(t: Tuning = DEFAULT_TUNING): SimState {
  return {
    tick: 0, mode: 'ride', cause: '', event: '',
    s: 0, v: t.startSpeed, theta: 0, gap: t.startGap,
    airH: 0, airVy: 0, spin: 0, grabTicks: 0, points: 0, lastTrick: 0,
  };
}

export function score(st: SimState): number {
  return Math.floor(st.s) + Math.floor(st.points);
}

const DEG = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

function wipe(st: SimState, cause: WipeCause): void {
  st.mode = 'wiped';
  st.cause = cause;
  st.event = 'wipe';
}

/** Advance one fixed tick. Pure: returns a new state. */
export function step(
  prev: SimState,
  input: Input,
  t: Tuning = DEFAULT_TUNING,
  level: Level = EMPTY_LEVEL,
): SimState {
  if (prev.mode === 'wiped') return prev.event ? { ...prev, event: '' } : prev;
  const st: SimState = { ...prev, event: '', tick: prev.tick + 1 };
  const dt = 1 / t.tickHz;
  const lip = t.lipAngleDeg;
  const s0 = st.s;

  if (st.mode === 'ride') {
    // 1. Carve against the wave's push toward the trough.
    const carve = clamp(input.carve, -1, 1);
    const turn = t.turnRateDeg / (1 + t.turnSpeedFalloff * st.v);
    const th0 = st.theta;
    const th = clamp(th0 + (carve * turn - t.wavePushDeg) * dt, 0, lip);
    st.theta = th;
    // 2. Gravity along the wall: climbing costs speed, dropping pays more back.
    const dh = t.barrelRadius * (Math.cos(th0 * DEG) - Math.cos(th * DEG));
    st.v -= (dh > 0 ? t.climbCost : t.dropGain) * dh;
    // 3. Speed settles toward a cruise speed that is higher on a high line.
    const cruise = t.cruiseSpeed + t.highLineBonus * (th / lip);
    st.v += (cruise - st.v) * t.speedRelax * dt;
    // 4. Stall.
    if (input.stall && st.v > t.stallFloor) st.v = Math.max(t.stallFloor, st.v - t.stallRate * dt);
    st.v = clamp(st.v, t.minSpeed, t.maxSpeed);
    // 5. Lip launch.
    if (th >= lip && carve > 0 && st.v >= t.launchMinSpeed) {
      st.mode = 'air';
      st.event = 'launch';
      st.airH = 0;
      st.airVy = t.launchVy + t.launchVyPerSpeed * (st.v - t.launchMinSpeed);
      st.spin = 0;
      st.grabTicks = 0;
    }
  } else {
    // Air: ballistic arc off the face; spin and grab; land or wipe out.
    st.airVy -= t.airGravity * dt;
    st.airH += st.airVy * dt;
    st.spin += clamp(input.spin, -1, 1) * t.spinRateDeg * dt;
    if (input.grab) st.grabTicks += 1;
    if (st.airH <= 0) {
      const m = Math.abs(st.spin) % 360;
      const off = Math.min(m, 360 - m);
      st.airH = 0;
      st.airVy = 0;
      if (off > t.landToleranceDeg) {
        wipe(st, 'landing');
        return st;
      }
      st.lastTrick =
        Math.round(Math.abs(st.spin) / 360) * t.spinScore + st.grabTicks * dt * t.grabScorePerSec;
      st.points += st.lastTrick;
      st.v = Math.min(t.maxSpeed, st.v + t.landBoost);
      st.theta = t.landThetaDeg;
      st.spin = 0;
      st.grabTicks = 0;
      st.mode = 'ride';
      st.event = 'land';
    }
  }

  // 6. Advance along the wave; the foam ball follows at wave speed.
  st.s = s0 + st.v * dt;
  st.gap = Math.min(t.maxGap, st.gap + (st.v - t.waveSpeed) * dt);
  if (st.gap < t.barrelBonusGap) st.points += t.barrelBonusPerSec * dt;

  // 7. Rocks: hit when a rock's position is crossed this tick at its angle.
  if (st.mode === 'ride') {
    for (const r of level.rocks) {
      const k = Math.floor((st.s - r.s) / level.loopLength);
      const rs = r.s + k * level.loopLength;
      if (k >= 0 && rs > s0 && Math.abs(st.theta - r.theta) <= t.rockHalfWidthDeg) {
        wipe(st, 'rock');
        return st;
      }
    }
  }

  // 8. Caught by the foam ball.
  if (st.gap <= 0) {
    st.gap = 0;
    wipe(st, 'foam');
  }
  return st;
}

export * from './replay';
