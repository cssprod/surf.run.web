// Engine-agnostic gameplay simulation. No rendering, DOM, clock or random
// calls in this folder: the Unity build ports it to C# and proves parity by
// replaying recorded inputs. The numbered tick order in step() is the spec.
import defaultTuning from '../data/tuning.json';
import tricks from '../data/tricks.json';
import boards from '../data/boards.json';

export type Tuning = typeof defaultTuning;
export const DEFAULT_TUNING: Tuning = defaultTuning;
export const TRICKS = tricks;
export type Board = (typeof boards)[number];
export const BOARDS: Board[] = boards;

/** Board stats are multipliers applied to the tuning for the run. */
export function applyBoard(t: Tuning, b: Board): Tuning {
  return {
    ...t,
    turnRateDeg: t.turnRateDeg * b.turn,
    landToleranceDeg: t.landToleranceDeg * b.land,
    flatBonus: t.flatBonus + b.flat,
  };
}

/** Player level from lifetime score: level n needs xpPerLevel * (n-1)^2. */
export function playerLevel(xp: number): number {
  return 1 + Math.floor(Math.sqrt(Math.max(0, xp) / TRICKS.xpPerLevel));
}
export function xpForLevel(level: number): number {
  return TRICKS.xpPerLevel * (level - 1) * (level - 1);
}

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
 * Item types. Collectibles: dollar, pearl, wax. Static hazards: rock, coral,
 * kelp, jelly (air). Moving hazards (angle from itemTheta): ice, jetski,
 * surfer. Power-ups: foil, magnet, nitro. Biome events: gust (pushes theta
 * for `len` metres), berg (short hard shove), bolt (speed boost if riding
 * high), vent (auto-launch). prompt: tutorial text, no rule.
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
  /** gust, berg: degrees per second, positive = up the wall */
  push?: number;
  /** gust, berg: metres the push lasts */
  len?: number;
}
export interface Chunk {
  id: string;
  length: number;
  waveSpeed?: number;
  radius?: number;
  /** [from, to] metres inside the chunk where the wave closes out */
  closeOut?: number[];
  /** Endless mode pick weight (default 1; 0 = never) */
  weight?: number;
  items: Item[];
}
export interface LevelData {
  id: string;
  name: string;
  sky: string;
  water: string;
  /** view only: short sight distance */
  dark?: boolean;
  chunks: Chunk[];
}
export interface Biome {
  name: string; sky: string; water: string; dark: boolean;
}
export interface Seg {
  id: string; biome: number;
  s0: number; s1: number; waveSpeed: number; radius: number; close0: number; close1: number;
}
/** A level flattened for the sim: absolute positions, items sorted by s. */
export interface Course {
  id: string;
  length: number;
  segs: Seg[];
  items: Item[];
  biomes: Biome[];
}

const biomeOf = (d: LevelData): Biome => ({ name: d.name, sky: d.sky, water: d.water, dark: !!d.dark });

function addChunk(c: Chunk, biome: number, s: number, speedAdd: number, segs: Seg[], items: Item[], t: Tuning): number {
  const co = c.closeOut && c.closeOut.length === 2 ? c.closeOut : null;
  segs.push({
    id: c.id, biome, s0: s, s1: s + c.length,
    waveSpeed: (c.waveSpeed ?? t.waveSpeed) + speedAdd, radius: c.radius ?? t.barrelRadius,
    close0: co ? s + co[0]! : -1, close1: co ? s + co[1]! : -1,
  });
  for (const it of c.items) items.push({ ...it, s: s + it.s });
  return s + c.length;
}

export function compileLevel(d: LevelData, t: Tuning = DEFAULT_TUNING): Course {
  const segs: Seg[] = [];
  const items: Item[] = [];
  let s = 0;
  for (const c of d.chunks) s = addChunk(c, 0, s, 0, segs, items, t);
  items.sort((a, b) => a.s - b.s);
  return { id: d.id, length: s, segs, items, biomes: [biomeOf(d)] };
}

/** Small seeded generator (mulberry32). The only source of randomness in the sim. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = a;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Endless mode: chunks drawn at random (by weight) from one biome's pool,
 * switching biome every endlessBiomeLength metres through a short empty
 * transition chunk. The wave speeds up a little with every biome. The same
 * seed always builds the same course.
 */
export function buildEndless(levels: LevelData[], seed: number, t: Tuning = DEFAULT_TUNING, total = 30000): Course {
  const rand = rng(seed);
  const segs: Seg[] = [];
  const items: Item[] = [];
  let s = 0;
  let prev = -1;
  for (let n = 0; s < total; n++) {
    let b = Math.floor(rand() * levels.length);
    if (b === prev) b = (b + 1) % levels.length;
    prev = b;
    const pool = levels[b]!.chunks.filter((c) => (c.weight ?? 1) > 0);
    const sum = pool.reduce((a, c) => a + (c.weight ?? 1), 0);
    const speedAdd = n * t.endlessSpeedRamp;
    const baseSpeed = pool[0]?.waveSpeed ?? t.waveSpeed;
    s = addChunk(
      { id: `transition-${n}`, length: 80, waveSpeed: baseSpeed, items: [20, 30, 40, 50, 60].map((x) => ({ t: 'dollar', s: x, th: 40 })) },
      b, s, speedAdd, segs, items, t,
    );
    const end = s + t.endlessBiomeLength;
    while (s < end && pool.length > 0) {
      let r = rand() * sum;
      let c = pool[0]!;
      for (const p of pool) { r -= p.weight ?? 1; if (r <= 0) { c = p; break; } }
      s = addChunk({ ...c, items: c.items.filter((it) => it.t !== 'prompt') }, b, s, speedAdd, segs, items, t);
    }
  }
  items.sort((a, b) => a.s - b.s);
  return { id: 'endless', length: s, segs, items, biomes: levels.map(biomeOf) };
}

/** Where a moving hazard is on the wall at a given tick (degrees). */
export function itemTheta(it: Item, tick: number, t: Tuning): number {
  const time = tick / t.tickHz;
  const lip = t.lipAngleDeg;
  if (it.t === 'ice') return (((it.th - t.iceDriftDeg * time) % lip) + lip) % lip;
  if (it.t === 'jetski' || it.t === 'surfer') {
    const jet = it.t === 'jetski';
    const ph = time / (jet ? t.jetskiPeriod : t.surferPeriod) + it.s * 0.013;
    const tri = 4 * Math.abs(ph - Math.floor(ph + 0.5)) - 1;
    return clamp(it.th + (jet ? t.jetskiAmpDeg : t.surferAmpDeg) * tri, 0, lip - 5);
  }
  return it.th;
}

// --- state --------------------------------------------------------------------
export type Mode = 'ride' | 'air' | 'wiped' | 'done';
export type WipeCause = '' | 'foam' | 'landing' | 'rock' | 'coral' | 'ice' | 'crash';
export type SimEvent = '' | 'launch' | 'land' | 'wipe' | 'finish' | 'revive';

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
  /** wind or shockwave pushing theta (deg/s) until distance gustEnd */
  gustPush: number;
  gustEnd: number;
  /** angle the surfer returns to the face at after this jump */
  landTheta: number;
  /** name of a locked trick tried on this jump ('' = none), for the HUD */
  locked: string;
  /** continues used this run, and seconds of hazard immunity after the last one */
  revives: number;
  graceT: number;
}

const NONE: readonly number[] = [];

export function createState(c: Course, t: Tuning = DEFAULT_TUNING): SimState {
  const wave = c.segs[0]?.waveSpeed ?? t.waveSpeed;
  return {
    tick: 0, mode: 'ride', cause: '', event: '', hits: NONE,
    s: 0, v: wave + t.startLead, theta: 0, gap: t.startGap, seg: 0, nextItem: 0,
    airH: 0, airVy: 0, spin: 0, flip: 0, grab: 0, grabTicks: 0,
    points: 0, coins: 0, combo: 0, comboT: 0, bestCombo: 0, lastTrick: 0, lastLabel: '',
    stunT: 0, foilT: 0, magnetT: 0, nitroT: 0, gustPush: 0, gustEnd: 0, landTheta: 0, locked: '', revives: 0, graceT: 0,
  };
}

export function score(st: SimState): number {
  return Math.floor(st.s) + Math.floor(st.points);
}
export function comboMult(combo: number, t: Tuning): number {
  return combo <= 0 ? 1 : Math.min(t.comboMax, 1 + t.comboStep * (combo - 1));
}

const DEG = Math.PI / 180;
function clamp(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}
/** Degrees away from the nearest multiple of `unit` (180 for spins, 360 for flips). */
const offSnap = (deg: number, unit: number): number => {
  const m = Math.abs(deg) % unit;
  return Math.min(m, unit - m);
};

function wipe(st: SimState, cause: WipeCause): void {
  st.mode = 'wiped';
  st.cause = cause;
  st.event = 'wipe';
}

function launch(st: SimState, vy: number, landTheta: number): void {
  st.mode = 'air';
  st.event = 'launch';
  st.airH = 0;
  st.airVy = vy;
  st.landTheta = landTheta;
  st.spin = 0; st.flip = 0; st.grab = 0; st.grabTicks = 0; st.locked = '';
}

function land(st: SimState, t: Tuning): void {
  const dt = 1 / t.tickHz;
  // Spins land on any half turn (a 180 rides out switch); flips need whole turns.
  const off = Math.max(offSnap(st.spin, 180), offSnap(st.flip, 360));
  st.airH = 0;
  st.airVy = 0;
  if (off > t.landToleranceDeg) {
    wipe(st, 'landing');
    return;
  }
  const halves = Math.round(Math.abs(st.spin) / 180);
  const flips = Math.round(Math.abs(st.flip) / 360);
  const grab = st.grab > 0 && st.grabTicks >= t.grabMinTicks ? TRICKS.grabs[st.grab - 1] : undefined;
  let pts = halves * TRICKS.spin.score + flips * TRICKS.flip.score;
  if (grab) pts += st.grabTicks * dt * t.grabScorePerSec * grab.mult;
  const names: string[] = [];
  if (halves === 1) names.push(TRICKS.spin.halfName);
  else if (halves > 1) names.push(`${halves * 180} ${TRICKS.spin.name}`);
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
  } else if (st.grabTicks > 0 || Math.abs(st.spin) > t.perfectLandDeg || Math.abs(st.flip) > t.perfectLandDeg) {
    // Tried something but it did not count (too little rotation or a short grab).
    names.push('Almost');
  }
  st.lastTrick = pts;
  st.lastLabel = names.join(' + ');
  st.v += t.landBoost;
  st.theta = st.landTheta;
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
      if (st.foilT > 0 || st.graceT > 0 || !near(t.rockHalfWidthDeg)) return false;
      wipe(st, it.t);
      return true;
    case 'kelp':
      if (st.foilT > 0 || st.graceT > 0 || !near(t.kelpHalfWidthDeg)) return false;
      st.v -= t.kelpSlow;
      return true;
    case 'ice':
    case 'jetski':
    case 'surfer': {
      const half = it.t === 'ice' ? t.iceHalfWidthDeg : t.crashHalfWidthDeg;
      if (st.mode !== 'ride' || st.graceT > 0 || Math.abs(st.theta - itemTheta(it, st.tick, t)) > half) return false;
      wipe(st, it.t === 'ice' ? 'ice' : 'crash');
      return true;
    }
    case 'gust':
      st.gustPush = it.push ?? t.gustPushDeg;
      st.gustEnd = it.s + (it.len ?? t.gustLen);
      return true;
    case 'berg':
      st.gustPush = it.push ?? t.bergPushDeg;
      st.gustEnd = it.s + (it.len ?? t.bergLen);
      return true;
    case 'bolt':
      if (st.mode === 'ride' && st.theta >= t.boltMinThetaDeg) st.nitroT = Math.max(st.nitroT, t.boltTime);
      return true;
    case 'vent':
      if (!near(t.ventHalfWidthDeg)) return false;
      launch(st, t.ventVy, st.theta);
      return true;
    case 'jelly':
      if (st.mode !== 'air' || st.graceT > 0) return false;
      st.stunT = t.stunTime;
      return true;
    default: return false;
  }
}

/**
 * Continue after a wipeout (paid for outside the sim). Back on the wave in the
 * trough at the start lead and gap, immune to hazards for reviveGraceTime.
 * The tick does not advance; replays record the tick it happened on.
 */
export function revive(prev: SimState, c: Course, t: Tuning): SimState {
  if (prev.mode !== 'wiped') return prev;
  const seg = c.segs[prev.seg]!;
  return {
    ...prev, mode: 'ride', cause: '', event: 'revive', hits: NONE,
    v: seg.waveSpeed + t.startLead, theta: 0, gap: t.startGap,
    airH: 0, airVy: 0, spin: 0, flip: 0, grab: 0, grabTicks: 0, locked: '',
    combo: 0, comboT: 0, stunT: 0, gustPush: 0, gustEnd: 0,
    revives: prev.revives + 1, graceT: t.reviveGraceTime,
  };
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
  st.graceT = Math.max(0, st.graceT - dt);
  const carve = clamp(input.carve, -1, 1);

  if (st.mode === 'ride') {
    // 1. Carve against the wave's push toward the trough.
    const turn = t.turnRateDeg / (1 + t.turnSpeedFalloff * st.v);
    const th0 = st.theta;
    const gust = st.s < st.gustEnd ? st.gustPush : 0;
    const th = clamp(th0 + (carve * turn - t.wavePushDeg + gust) * dt, 0, lip);
    st.theta = th;
    // 2. Gravity along the wall: climbing costs speed, dropping pays more back.
    const dh = seg.radius * (Math.cos(th0 * DEG) - Math.cos(th * DEG));
    st.v -= (dh > 0 ? t.climbCost : t.dropGain) * dh;
    // 3. Speed settles toward a cruise speed that is higher on a high line.
    const cruise = wave + t.cruiseOffset + t.highLineBonus * (th / lip) + t.flatBonus * (1 - th / lip);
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
      launch(st, t.launchVy + t.launchVyPerSpeed * (st.v - (wave + t.launchMinOffset)), t.landThetaDeg);
    }
  } else {
    // Air: ballistic arc off the face; spin, backflip, grab; land or wipe out.
    st.airVy -= t.airGravity * dt;
    st.airH += st.airVy * dt;
    st.spin += clamp(input.spin, -1, 1) * t.spinRateDeg * dt;
    if (carve < 0) {
      if (TRICKS.flip.level <= t.trickLevel) st.flip += -carve * t.flipRateDeg * dt;
      else st.locked = TRICKS.flip.name;
    }
    if (input.grab > 0) {
      const g = TRICKS.grabs[input.grab - 1];
      if (g && g.level <= t.trickLevel) {
        if (st.grab === 0) st.grab = input.grab;
        if (input.grab === st.grab) st.grabTicks += 1;
      } else if (g) st.locked = g.name;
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
