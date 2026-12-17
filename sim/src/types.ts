// Types and data of the simulation (handoff/sim-spec.md sections 2, 4, 5, 9.5,
// 12, 13). Frozen by WP0: later packages fill the function bodies in the other
// files and must not rename anything here without changing every user.
// Pure: no DOM, clock or random calls in sim/.
import tuningJson from '../data/tuning.json';
import tricksJson from '../data/tricks.json';
import boardsJson from '../data/boards.json';
import upgradesJson from '../data/upgrades.json';

// ---------------------------------------------------------------- data

/** Every gameplay number (sim-spec section 14). Flags are 0 or 1. */
export type Tuning = typeof tuningJson;
export const DEFAULT_TUNING: Tuning = tuningJson;

export interface Trick { name: string; score: number; level: number }
export interface Grab { name: string; mult: number; level: number }
/** `flip` is the backflip, `front` the front flip (sim-spec 9.1). */
export interface Tricks { xpPerLevel: number; spin: Trick; flip: Trick; front: Trick; grabs: Grab[] }
export const TRICKS: Tricks = tricksJson;

/** sim-spec section 12; `turn` x steerSpeed, `land` x landToleranceDeg, `pop` x jumpVy, lipVy, rampVy, ventVy */
export interface Board { id: string; name: string; price: number; desc: string; turn: number; land: number; pop: number }
export const BOARDS: Board[] = boardsJson;

/** `keys[k][n - 1]` is the value of tuning key `k` at upgrade level `n`; level 0 is the tuning default. */
export interface Upgrade { id: string; name: string; keys: Record<string, number[]>; prices: number[] }
export const UPGRADES: Upgrade[] = upgradesJson as unknown as Upgrade[];

// ---------------------------------------------------------------- input

/**
 * sim-spec section 2. `spin`: -1, 0 or 1, the spin command in a big air (-1 is
 * clockwise seen from above, labelled Backside: the rider rides regular
 * and faces the toe rail, so a counter-clockwise turn leads with his chest); `flip`: -1 front flip, 1
 * backflip, 0 none; `grab`: hold the equipped grab in the air.
 */
export interface Input {
  steer: number; jump: boolean; crouch: boolean; revive: boolean; spin: number; flip: number; grab: boolean;
}
export const NO_INPUT: Input = Object.freeze({ steer: 0, jump: false, crouch: false, revive: false, spin: 0, flip: 0, grab: false });

// ---------------------------------------------------------------- level files

/** Level file, format 2 (`levels/<id>.json`, sim-spec 4.1). */
export interface LevelData {
  format: 2; id: string; name: string; sky: string; water: string; dark?: boolean; chunks: Chunk[];
}
export interface Chunk {
  id: string; length: number; waveSpeed?: number; radius?: number;
  /** [from, to] authored metres in the chunk: a tube over exactly these metres */
  closeOut?: number[];
  /** full loops required before the tube exit, default 0 */
  tubeLoops?: number;
  /** Endless pick weight, default 1, 0 = never */
  weight?: number;
  items: Item[];
}
export interface Item {
  t: string;
  /** authored metres from the chunk start */
  s: number;
  /** -1 = left lip, 0 = centre line, +1 = right lip */
  x: number;
  /** pickup that is only reachable in the air */
  air?: boolean;
  /** display height in metres (view only) */
  h?: number;
  /** prompt id */
  text?: string;
  /** gust, berg: m/s (+ = right) */
  push?: number;
  /** gust, berg: authored metres */
  len?: number;
  /** jetski (shark): leaps at the rider. Default false */
  leap?: boolean;
  /** pearl only: its bit, 0 to 29, unique in the level */
  gem?: number;
  /** true = added by the remodel; absent = an item of the original level */
  add?: boolean;
}

/**
 * Format 1: the original single-wall files (`levels/legacy/*.json`) and old
 * editor levels from localStorage `surfrun.custom`. `th` is the old angle in
 * degrees around the barrel; pushes are degrees per second. `compileLevel`
 * accepts it (sim-spec 4.2, map of 10.2 on the right side).
 */
export interface LegacyLevel {
  format?: 1; id: string; name: string; sky: string; water: string; dark?: boolean; chunks: LegacyChunk[];
}
export interface LegacyChunk {
  id: string; length: number; waveSpeed?: number; radius?: number; closeOut?: number[]; weight?: number;
  items: LegacyItem[];
}
export interface LegacyItem { t: string; s: number; th: number; air?: boolean; text?: string; push?: number; len?: number }

// ---------------------------------------------------------------- compiled course

export interface Seg {
  id: string; biome: number;
  /** world metres */
  s0: number; s1: number;
  /** world metres per authored metre in this segment */
  ls: number;
  /** (waveSpeed ?? t.waveSpeed) * speedScale; Endless: endlessV0 (speed then follows endlessCurve) */
  speed: number;
  radius: number;
  /** radius / refRadius */
  scale: number;
  /** tube span in world metres, -1 if none */
  close0: number; close1: number;
  tubeLoops: number;
}
export interface CItem {
  t: string;
  /** world metres */
  s: number;
  /** reference metres (file x * W) */
  x: number;
  air: boolean;
  /** display height (view only) */
  h: number;
  text: string;
  /** gust, berg: m/s */
  push: number;
  /** gust, berg: world metres */
  len: number;
  leap: boolean;
  /** pearl bit, else -1 */
  gem: number;
  /** a hazard inside a tube span: under the wave, never tested */
  sub: boolean;
}
export interface Biome { name: string; sky: string; water: string; dark: boolean }
export interface Course {
  id: string; endless: boolean;
  /** world metres */
  length: number;
  segs: Seg[]; items: CItem[]; biomes: Biome[];
  /** levelSpeedStep; Endless 0 (endlessCurve) */
  speedStep: number;
  /** Endless: endlessD4, where the curve reaches its top speed; levels: 0 */
  capDist: number;
  par: number; coinsPlaced: number; gems: number;
  /** fnv1a32 of the course string, 8 lowercase hex digits */
  hash: string;
}

// ---------------------------------------------------------------- state

export type Mode = 'ride' | 'air' | 'wiped' | 'done';
export type Cause = '' | 'rock' | 'coral' | 'ice' | 'crash' | 'shark' | 'closeout' | 'foam';
export type Launch = '' | 'hop' | 'lip' | 'ramp' | 'vent';

export interface SimState {
  tick: number; mode: Mode; cause: Cause;
  /** EV bits set on this tick only */
  ev: number;
  /** course.items indices that had an effect on this tick */
  hits: readonly number[];
  s: number; v: number; x: number; vx: number; h: number; vh: number;
  seg: number; nextItem: number; speedLevel: number;
  crouch: boolean; duckT: number; duckCd: number; jumpHeld: boolean; jumpBuf: number;
  /** ticks crouch has been held riding, at most chargeTicksFull (kept on the release tick only) */
  charge: number;
  launch: Launch; launchTick: number; launchVy: number; perfect: boolean;
  /** the lip a lip air left (-1 left, 1 right), 0 otherwise: the lip drop of 6.4 */
  lipSide: number;
  /** the lip will launch: cleared by a lip launch, set again low on the face (lipRearmFrac) */
  lipArmed: boolean;
  spin: number; flip: number; spinDir: number; grabTicks: number;
  points: number; coins: number; gems: number; gemMask: number;
  combo: number; comboT: number; bestCombo: number;
  lastTrick: number; lastLabel: string; prevLabel: string;
  shield: number; foilT: number; magnetT: number; doubleT: number; nitroT: number; invulnT: number; foamT: number;
  pushV: number; pushEnd: number;
  tubeK: number; inTube: boolean; tubeTravel: number; tubeLoops: number; tubeOpen: boolean;
  /** index of the last segment whose tube was announced, -1 */
  tubeWarned: number;
  /** armed leaping shark, -1 if none */
  leapItem: number; leapTick: number; leapX1: number; leapAimed: boolean;
  revives: number;
  // run counters, only ever rising
  nAirs: number; nTricks: number; nSpins: number; n720: number; nFlips: number; nGrabs: number; bestTrick: number;
  nLoops: number; bestTubeLoops: number; nTubes: number; nPerfect: number; nNear: number; nSmash: number;
  nDodge: number; nDuck: number; nStumble: number; nShield: number; nRamp: number; nLipL: number; nLipR: number;
  airTicks: number; wallTicks: number; topSpeed: number;
  // feats (sim-spec 7.3): close-call streak, coin run, distance milestones
  nearStreak: number; nearT: number; bestNear: number; nOver: number;
  coinRun: number; coinT: number; nCoinRuns: number; nMilestone: number;
}

/** Event bits of `SimState.ev` (32-bit). */
export const EV = Object.freeze({
  LAUNCH: 1, LAND: 2, WIPE: 4, FINISH: 8, PICKUP: 16, STUMBLE: 32, SHIELD: 64, REVIVE: 128,
  SPEEDUP: 256, TUBE_WARN: 512, TUBE_IN: 1024, LOOP: 2048, TUBE_OPEN: 4096, TUBE_OUT: 8192,
  PERFECT: 16384, NEAR: 32768, SMASH: 65536, LEAP: 131072, DODGE: 262144, BOOST: 524288,
  COMBO_BREAK: 1048576, PUSH: 2097152, SNAP: 4194304,
  OVER: 8388608, COIN_RUN: 16777216, MILESTONE: 33554432,
} as const);
export type EvName = keyof typeof EV;

// ---------------------------------------------------------------- run summary

export type RunMode = 'level' | 'endless' | 'daily' | 'custom';
export interface RunSummary {
  level: string; mode: RunMode; seed?: number; finished: boolean; cause: Cause;
  ticks: number; seconds: number; dist: number; score: number; par: number;
  coins: number; coinsPlaced: number; gems: number; gemMask: number; bestCombo: number;
  airs: number; tricks: number; spins: number; spins720: number; flips: number; grabs: number; bestTrick: number;
  loops: number; bestTubeLoops: number; tubes: number; perfects: number; nearMisses: number; smashes: number;
  dodges: number; ducks: number; stumbles: number; shieldsUsed: number; ramps: number; lipLeft: number; lipRight: number;
  airSeconds: number; wallSeconds: number; topSpeed: number; revives: number;
  /** feats: longest close-call streak, hazards hopped right over, coin runs, distance milestones */
  bestNearStreak: number; overs: number; coinRuns: number; milestones: number;
  /** no stumble, no shield used, no revive */
  hitless: boolean;
}

// ---------------------------------------------------------------- replays (sim-spec 13, 15)

/**
 * [steer * 20, flags, tick count]. Flags: bit0 jump, bit1 crouch, bit2 revive,
 * bit3 grab, bit4 spin +1, bit5 spin -1, bit6 flip +1, bit7 flip -1.
 */
export type Frame = [steer20: number, flags: number, count: number];
export interface Checkpoint {
  tick: number; s: number; v: number; x: number; vx: number; h: number; points: number; coins: number; mode: Mode;
}
export interface Replay {
  version: 4; level: string; mode: RunMode; seed?: number; tuning: Tuning;
  /** checked before the run starts */
  course: { hash: string; total?: number };
  frames: Frame[]; name?: string; about?: string;
  checkpoints?: Checkpoint[];
  expect: { ticks: number; s: number; score: number; coins: number; gems: number; mode: Mode; cause: Cause };
}

/** Options of `buildEndless` (sim-spec 11). */
export interface EndlessOpts { total?: number; campaign?: number }
