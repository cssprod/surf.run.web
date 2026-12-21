// Input recording. A replay is the full recipe for a run: tuning, level id
// and every tick's input, plus the result the sim must reproduce.
import {
  DEFAULT_TUNING, createState, revive, score, step,
  type Course, type Input, type Mode, type SimState, type Tuning, type WipeCause,
} from './index';

/** [carve x100, spin, flags (bit 0 = stall, bits 1-2 = grab), tick count] */
export type Frame = [number, number, number, number];

export interface Replay {
  version: 2;
  level: string;
  /** Endless mode course seed */
  seed?: number;
  tuning: Tuning;
  frames: Frame[];
  /** ticks at which a continue was used (applied before the next input) */
  revives?: number[];
  /** golden replays only: label, and state sampled every 300 ticks to locate a divergence */
  name?: string;
  about?: string;
  checkpoints?: Array<{ tick: number; s: number; v: number; theta: number; gap: number; points: number; coins: number; mode: Mode }>;
  expect: { ticks: number; s: number; score: number; coins: number; mode: Mode; cause: WipeCause };
}

/** Snap input to the values a replay can store. Always step with the result. */
export function quantize(i: Input): Input {
  const c = Math.round(Math.max(-1, Math.min(1, i.carve)) * 100) / 100;
  return {
    carve: c === 0 ? 0 : c, stall: i.stall,
    spin: i.spin > 0 ? 1 : i.spin < 0 ? -1 : 0,
    grab: i.grab >= 1 && i.grab <= 3 ? Math.floor(i.grab) : 0,
  };
}

export class Recorder {
  frames: Frame[] = [];
  revives: number[] = [];
  revive(tick: number): void { this.revives.push(tick); }
  push(i: Input): void {
    const c = Math.round(i.carve * 100);
    const f = (i.stall ? 1 : 0) | (i.grab << 1);
    const last = this.frames[this.frames.length - 1];
    if (last && last[0] === c && last[1] === i.spin && last[2] === f) last[3] += 1;
    else this.frames.push([c, i.spin, f, 1]);
  }
  finish(course: Course, tuning: Tuning, end: SimState, seed?: number): Replay {
    return {
      version: 2, level: course.id, ...(seed === undefined ? {} : { seed }), tuning: { ...tuning }, frames: this.frames,
      ...(this.revives.length ? { revives: this.revives } : {}),
      expect: { ticks: end.tick, s: end.s, score: score(end), coins: end.coins, mode: end.mode, cause: end.cause },
    };
  }
}

export function decodeFrames(frames: Frame[]): Input[] {
  if (!Array.isArray(frames) || frames.length > MAX_REPLAY_FRAMES) throw new Error('Replay has too many input frames.');
  const out: Input[] = [];
  let ticks = 0;
  for (const frame of frames) {
    if (!Array.isArray(frame) || frame.length !== 4) throw new Error('Replay contains a malformed input frame.');
    const [c, spin, f, n] = frame;
    if (!Number.isInteger(c) || c < -100 || c > 100 ||
        !Number.isInteger(spin) || spin < -1 || spin > 1 ||
        !Number.isInteger(f) || f < 0 || f > 7 ||
        !Number.isSafeInteger(n) || n <= 0 || (ticks += n) > MAX_REPLAY_TICKS) {
      throw new Error('Replay contains invalid or excessive input data.');
    }
    const inp: Input = { carve: c / 100, stall: (f & 1) !== 0, spin, grab: f >> 1 };
    for (let k = 0; k < n; k++) out.push(inp);
  }
  return out;
}

const MAX_REPLAY_FRAMES = 250_000;
const MAX_REPLAY_TICKS = 1_000_000;
const MAX_REPLAY_BYTES = 5 * 1024 * 1024;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validate imported replay data before expanding frames or starting playback. */
export function validateReplay(value: unknown): Replay {
  if (!record(value)) throw new Error('Replay must be a JSON object.');
  const r = value;
  if (r.version !== 2) throw new Error('Unsupported replay version.');
  if (typeof r.level !== 'string' || !r.level.trim() || r.level.length > 128) throw new Error('Invalid replay level.');
  if (!record(r.tuning)) throw new Error('Replay tuning is missing.');
  const tuning = r.tuning;
  const tuningKeys = Object.keys(DEFAULT_TUNING);
  if (tuningKeys.some((k) => typeof tuning[k] !== 'number' || !Number.isFinite(tuning[k]) || Math.abs(tuning[k] as number) > 1_000_000) ||
      Object.keys(tuning).some((k) => !tuningKeys.includes(k))) {
    throw new Error('Replay tuning contains missing, unknown or invalid values.');
  }
  if ((tuning.tickHz as number) <= 0 || (tuning.tickHz as number) > 1000) throw new Error('Invalid replay tick rate.');
  if (!Array.isArray(r.frames) || r.frames.length > MAX_REPLAY_FRAMES) throw new Error('Replay has too many input frames.');
  let ticks = 0;
  for (const frame of r.frames) {
    if (!Array.isArray(frame) || frame.length !== 4) throw new Error('Replay contains a malformed input frame.');
    const [carve, spin, flags, count] = frame;
    if (!Number.isInteger(carve) || carve < -100 || carve > 100 ||
        !Number.isInteger(spin) || spin < -1 || spin > 1 ||
        !Number.isInteger(flags) || flags < 0 || flags > 7 ||
        !Number.isSafeInteger(count) || count <= 0) {
      throw new Error('Replay contains an invalid input value.');
    }
    ticks += count;
    if (ticks > MAX_REPLAY_TICKS) throw new Error('Replay is too long to import safely.');
  }
  if (!record(r.expect)) throw new Error('Replay result is missing.');
  const e = r.expect;
  const modes: Mode[] = ['ride', 'air', 'wiped', 'done'];
  const causes: WipeCause[] = ['', 'foam', 'landing', 'rock', 'coral', 'ice', 'crash'];
  if (!Number.isSafeInteger(e.ticks) || e.ticks !== ticks ||
      typeof e.s !== 'number' || !Number.isFinite(e.s) || e.s < 0 ||
      !Number.isSafeInteger(e.score) || (e.score as number) < 0 ||
      !Number.isSafeInteger(e.coins) || (e.coins as number) < 0 ||
      !modes.includes(e.mode as Mode) || !causes.includes(e.cause as WipeCause)) {
    throw new Error('Replay result does not match its input data.');
  }
  if (r.seed !== undefined && (!Number.isSafeInteger(r.seed) || (r.seed as number) < 0 || (r.seed as number) > 0xffffffff)) {
    throw new Error('Invalid endless-mode seed.');
  }
  if (r.revives !== undefined) {
    if (!Array.isArray(r.revives) || r.revives.length > 100) throw new Error('Invalid replay continue history.');
    let previous = -1;
    for (const tick of r.revives) {
      if (!Number.isSafeInteger(tick) || tick <= previous || tick <= 0 || tick > ticks) {
        throw new Error('Replay continue ticks must be unique, ordered and within the replay.');
      }
      previous = tick;
    }
  }
  if (r.name !== undefined && (typeof r.name !== 'string' || r.name.length > 200)) throw new Error('Invalid replay name.');
  if (r.about !== undefined && (typeof r.about !== 'string' || r.about.length > 2000)) throw new Error('Invalid replay description.');
  if (r.checkpoints !== undefined && (!Array.isArray(r.checkpoints) || r.checkpoints.length > 10_000)) {
    throw new Error('Invalid replay checkpoints.');
  }
  return value as unknown as Replay;
}

/** Upper bound used by the browser importer before reading a file into memory. */
export const MAX_REPLAY_FILE_BYTES = MAX_REPLAY_BYTES;

export function runReplay(r: Replay, course: Course): SimState {
  let st = createState(course, r.tuning);
  const rv = r.revives ?? [];
  for (const inp of decodeFrames(r.frames)) {
    if (st.mode === 'wiped' && rv.includes(st.tick)) st = revive(st, course, r.tuning);
    st = step(st, inp, r.tuning, course);
  }
  return st;
}

export function replayMatches(r: Replay, end: SimState): boolean {
  const e = r.expect;
  return end.tick === e.ticks && end.s === e.s && score(end) === e.score &&
    end.coins === e.coins && end.mode === e.mode && end.cause === e.cause;
}
