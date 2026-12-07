// Engine-agnostic gameplay simulation. No rendering, DOM, clock or random
// calls in this folder: the Unity build ports it to C# and proves parity by
// replaying recorded inputs. The numbered tick order in step() is the spec.
import defaultTuning from '../data/tuning.json';
import tricks from '../data/tricks.json';

export type Tuning = typeof defaultTuning;
export const DEFAULT_TUNING: Tuning = defaultTuning;
export const TRICKS = tricks;

/** One tick of player input. Quantize (see replay.ts) before stepping. */
export interface Input {
  /** ride: -1 (drop to trough) .. 1 (carve up the wall); air: below 0 = backflip */
  carve: number;
  stall: boolean;
  /** air: -1 / 0 / 1 */
  spin: number;
  /** air: 0 = none, 1..3 = grab from tricks.json */
  grab: number;
}
export const NO_INPUT: Input = { carve: 0, stall: false, spin: 0, grab: 0 };

// --- level data ---------------------------------------------------------------
/**
 * Item types: dollar, pearl, wax (collectibles); rock, coral, kelp, jelly
 * (hazards); foil, magnet, nitro (power-ups); prompt (tutorial text, no rule).
 */
export interface Item {
  t: string;
  /** metres from the start of the chunk (absolute once compiled) */
  s: number;
  /** degrees around the barrel */
  th: number;
  /** true = only reachable in the air */
  air?: boolean;
  text?: string;
}
export interface Chunk {
  id: string;
  length: number;
  waveSpeed?: number;
  radius?: number;
  /** [from, to] metres inside the chunk where the wave closes out */
  closeOut?: number[];
  items: Item[];
}
export interface LevelData {
  id: string;
  name: string;
  sky: string;
  water: string;
  chunks: Chunk[];
}
export interface Seg {
  s0: number; s1: number; waveSpeed: number; radius: number; close0: number; close1: number;
}
/** A level flattened for the sim: absolute positions, items sorted by s. */
export interface Course {
  id: string;
  length: number;
  segs: Seg[];
  items: Item[];
}

export function compileLevel(d: LevelData, t: Tuning = DEFAULT_TUNING): Course {
  const segs: Seg[] = [];
  const items: Item[] = [];
  let s = 0;
  for (const c of d.chunks) {
    const co = c.closeOut && c.closeOut.length === 2 ? c.closeOut : null;
    segs.push({
      s0: s, s1: s + c.length,
      waveSpeed: c.waveSpeed ?? t.waveSpeed, radius: c.radius ?? t.barrelRadius,
      close0: co ? s + co[0]! : -1, close1: co ? s + co[1]! : -1,
    });
    for (const it of c.items) items.push({ ...it, s: s + it.s });
    s += c.length;
  }
  items.sort((a, b) => a.s - b.s);
  return { id: d.id, length: s, segs, items };
}

// --- state --------------------------------------------------------------------
export type Mode = 'ride' | 'air' | 'wiped' | 'done';
export type WipeCause = '' | 'foam' | 'landing' | 'rock' | 'coral';
export type SimEvent = '' | 'launch' | 'land' | 'wipe' | 'finish';

export interface SimState {
  tick: number;
  mode: Mode;
  cause: WipeCause;
  /** what happened on this tick, for view and audio */
  event: SimEvent;
  /** indices into course.items touched on this tick */
  hits: readonly number[];
  /** distance along the wave, metres */
  s: number;
  /** forward speed, m/s */
  v: number;
  /** angle around the barrel cross-section, degrees (0 = trough) */
  theta: number;
  /** distance ahead of the foam ball, metres; 0 = wipeout */
  gap: number;
  seg: number;
  nextItem: number;
  /** air: height off the wave face (m) and its rate (m/s) */
  airH: number;
  airVy: number;
  /** air: rotation since launch, degrees */
  spin: number;
  flip: number;
  /** air: grab chosen for this jump (0 = none) and ticks held */
  grab: number;
  grabTicks: number;
  /** trick and barrel-bonus points (distance is added by score()) */
  points: number;
  coins: number;
  /** tricks landed in the current chain, and seconds until the chain drops */
  combo: number;
  comboT: number;
  bestCombo: number;
  /** points and name of the most recent landed trick */
  lastTrick: number;
  lastLabel: string;
  /** seconds remaining */
  stunT: number;
  foilT: number;
  magnetT: number;
  nitroT: number;
}

const NONE: readonly number[] = [];

export function createState(c: Course, t: Tuning = DEFAULT_TUNING): SimState {
  const wave = c.segs[0]?.waveSpeed ?? t.waveSpeed;
  return {
    tick: 0, mode: 'ride', cause: '', event: '', hits: NONE,
    s: 0, v: wave + t.startLead, theta: 0, gap: t.startGap, seg: 0, nextItem: 0,
    airH: 0, airVy: 0, spin: 0, flip: 0, grab: 0, grabTicks: 0,
    points: 0, coins: 0, combo: 0, comboT: 0, bestCombo: 0, lastTrick: 0, lastLabel: '',
    stunT: 0, foilT: 0, magnetT: 0, nitroT: 0,
  };
}

export function score(st: SimState): number {
  return Math.floor(st.s) + Math.floor(st.points);
}
export function comboMult(combo: number, t: Tuning): number {
  return combo <= 0 ? 1 : Math.min(t.comboMax, 1 + t.comboStep * (combo - 1));
}

const DEG = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);
const offUpright = (deg: number): number => {
  const m = Math.abs(deg) % 360;
  return Math.min(m, 360 - m);
};

function wipe(st: SimState, cause: WipeCause): void {
  st.mode = 'wiped';
  st.cause = cause;
  st.event = 'wipe';
}

function land(st: SimState, t: Tuning): void {
  const dt = 1 / t.tickHz;
  const off = Math.max(offUpright(st.spin), offUpright(st.flip));
  st.airH = 0;
  st.airVy = 0;
  if (off > t.landToleranceDeg) {
    wipe(st, 'landing');
    return;
  }
  const turns = Math.round(Math.abs(st.spin) / 360);
  const flips = Math.round(Math.abs(st.flip) / 360);
  const grab = st.grabTicks >= t.grabMinTicks ? TRICKS.grabs[st.grab - 1] : undefined;
  let pts = turns * TRICKS.spin.score + flips * TRICKS.flip.score;
  if (grab) pts += st.grabTicks * dt * t.grabScorePerSec * grab.mult;
  const names: string[] = [];
  if (turns > 0) names.push(`${turns * 360} ${TRICKS.spin.name}`);
  if (flips > 0) names.push(flips > 1 ? `${flips}x ${TRICKS.flip.name}` : TRICKS.flip.name);
  if (grab) names.push(grab.name);
  if (pts > 0) {
    if (off <= t.perfectLandDeg) {
      pts += t.landBonus;
      names.unshift('Clean');
    }
    st.combo += 1;
    st.comboT = t.comboTime;
    st.bestCombo = Math.max(st.bestCombo, st.combo);
    pts *= comboMult(st.combo, t);
    st.points += pts;
  }
  st.lastTrick = pts;
  st.lastLabel = names.join(' + ');
  st.v += t.landBoost;
  st.theta = t.landThetaDeg;
  st.spin = 0;
  st.flip = 0;
  st.grab = 0;
  st.grabTicks = 0;
  st.mode = 'ride';
  st.event = 'land';
}

/** Apply one item the surfer has just passed. Returns true if it was touched. */
function touch(st: SimState, it: Item, t: Tuning): boolean {
  const near = (half: number): boolean => st.mode === 'ride' && Math.abs(st.theta - it.th) <= half;
  const pick = (): boolean =>
    st.magnetT > 0 || (it.air ? st.mode === 'air' : near(t.pickupHalfWidthDeg));
  switch (it.t) {
    case 'dollar': if (!pick()) return false; st.coins += 1; return true;
    case 'pearl': if (!pick()) return false; st.coins += t.pearlValue; return true;
    case 'wax':
      if (!pick()) return false;
      if (st.combo > 0) st.comboT = Math.min(t.comboTimeMax, st.comboT + t.waxTime);
      return true;
    case 'foil': if (!pick()) return false; st.foilT = t.foilTime; return true;
    case 'magnet': if (!pick()) return false; st.magnetT = t.magnetTime; return true;
    case 'nitro': if (!pick()) return false; st.nitroT = t.nitroTime; return true;
    case 'rock':
    case 'coral':
      if (st.foilT > 0 || !near(t.rockHalfWidthDeg)) return false;
      wipe(st, it.t);
      return true;
    case 'kelp':
      if (st.foilT > 0 || !near(t.kelpHalfWidthDeg)) return false;
      st.v -= t.kelpSlow;
      return true;
    case 'jelly':
      if (st.mode !== 'air') return false;
      st.stunT = t.stunTime;
      return true;
    default: return false;
  }
}

/** Advance one fixed tick. Pure: returns a new state. */
export function step(prev: SimState, rawInput: Input, t: Tuning, c: Course): SimState {
  if (prev.mode === 'wiped' || prev.mode === 'done') {
    return prev.event || prev.hits.length ? { ...prev, event: '', hits: NONE } : prev;
  }
  const st: SimState = { ...prev, event: '', hits: NONE, tick: prev.tick + 1 };
  const dt = 1 / t.tickHz;
  const lip = t.lipAngleDeg;

  // 0. Current segment, wave speed (faster inside a close-out), timers, stun.
  while (st.seg < c.segs.length - 1 && st.s >= c.segs[st.seg]!.s1) st.seg += 1;
  const seg = c.segs[st.seg]!;
  const closing = st.s >= seg.close0 && st.s < seg.close1;
  const wave = seg.waveSpeed * (closing ? t.closeOutSpeedMul : 1);
  const input = st.stunT > 0 ? NO_INPUT : rawInput;
  st.stunT = Math.max(0, st.stunT - dt);
  st.foilT = Math.max(0, st.foilT - dt);
  st.magnetT = Math.max(0, st.magnetT - dt);
  st.nitroT = Math.max(0, st.nitroT - dt);
  const carve = clamp(input.carve, -1, 1);

  if (st.mode === 'ride') {
    // 1. Carve against the wave's push toward the trough.
    const turn = t.turnRateDeg / (1 + t.turnSpeedFalloff * st.v);
    const th0 = st.theta;
    const th = clamp(th0 + (carve * turn - t.wavePushDeg) * dt, 0, lip);
    st.theta = th;
    // 2. Gravity along the wall: climbing costs speed, dropping pays more back.
    const dh = seg.radius * (Math.cos(th0 * DEG) - Math.cos(th * DEG));
    st.v -= (dh > 0 ? t.climbCost : t.dropGain) * dh;
    // 3. Speed settles toward a cruise speed that is higher on a high line.
    const cruise = wave + t.cruiseOffset + t.highLineBonus * (th / lip);
    st.v += (cruise - st.v) * t.speedRelax * dt;
    // 4. Stall, nitro, speed limits.
    const floor = wave + t.stallFloorOffset;
    if (input.stall && st.v > floor) st.v = Math.max(floor, st.v - t.stallRate * dt);
    if (st.nitroT > 0) st.v = Math.max(st.v, wave + t.nitroBoost);
    st.v = clamp(st.v, wave + t.minSpeedOffset, wave + t.maxSpeedOffset);
    // 5. Trick chain timer.
    if (st.combo > 0) {
      st.comboT -= dt;
      if (st.comboT <= 0) { st.combo = 0; st.comboT = 0; }
    }
    // 6. Lip launch (the lip is shut inside a close-out).
    if (!closing && th >= lip && carve > 0 && st.v >= wave + t.launchMinOffset) {
      st.mode = 'air';
      st.event = 'launch';
      st.airH = 0;
      st.airVy = t.launchVy + t.launchVyPerSpeed * (st.v - (wave + t.launchMinOffset));
      st.spin = 0; st.flip = 0; st.grab = 0; st.grabTicks = 0;
    }
  } else {
    // Air: ballistic arc off the face; spin, backflip, grab; land or wipe out.
    st.airVy -= t.airGravity * dt;
    st.airH += st.airVy * dt;
    st.spin += clamp(input.spin, -1, 1) * t.spinRateDeg * dt;
    if (carve < 0) st.flip += -carve * t.flipRateDeg * dt;
    if (input.grab > 0) {
      if (st.grab === 0) st.grab = input.grab;
      if (input.grab === st.grab) st.grabTicks += 1;
    }
    if (st.airH <= 0) {
      land(st, t);
      if (st.mode === 'wiped') return st;
    }
  }

  // 7. Advance along the wave; the foam ball follows at wave speed.
  st.s += st.v * dt;
  st.gap = Math.min(t.maxGap, st.gap + (st.v - wave) * dt);
  if (st.gap < t.barrelBonusGap) st.points += t.barrelBonusPerSec * dt;

  // 8. Items passed this tick, in order.
  let hits: number[] | null = null;
  while (st.nextItem < c.items.length && c.items[st.nextItem]!.s <= st.s) {
    const i = st.nextItem++;
    if (touch(st, c.items[i]!, t)) (hits ??= []).push(i);
    if (st.mode === 'wiped') break;
  }
  if (hits) st.hits = hits;
  if (st.mode === 'wiped') return st;

  // 9. Caught by the foam ball, or reached the end of the level.
  if (st.gap <= 0) {
    st.gap = 0;
    wipe(st, 'foam');
  } else if (st.s >= c.length) {
    st.mode = 'done';
    st.event = 'finish';
  }
  return st;
}

export * from './replay';
