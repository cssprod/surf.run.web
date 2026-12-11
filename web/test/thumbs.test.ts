// Thumb bots (docs/bot-plan.md item 4): how often a human thumb pulls off each
// air trick by touch, over the range of timings, speeds and sizes real thumbs
// use, with seeded wobble. Every trial is a plain Sunset Cove lip air on the
// real Controls (pointer events in, Controls.sample() -> quantize -> step).
// The table shows where a move is fussy; the floors keep ordinary thumbs
// succeeding. THUMBS_WRITE=1 writes the table to docs/thumbs.txt.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import {
  BOARDS, DEFAULT_TUNING, applyLoadout, compileLevel, createState, quantize, rng, step, tubeK,
  type Course, type SimState, type Tuning,
} from '../../sim/src/index';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import { pdown, pmove, rig, type Rig } from './input-env';

const STEER = 1, PAD = 2;
const X0 = 330, Y0 = 600;

type Gesture =
  | { kind: 'flick'; dir: number; speed: number; frames: number }
  | { kind: 'circle'; dir: number; r: number; frames: number }
  | { kind: 'push'; dir: number; dist: number }
  | { kind: 'grab' };

interface Trial { ok: boolean; spins: number; flips: number; grabs: number; stumble: boolean; landed: boolean }

function setup(board: string): { t: Tuning; c: Course } {
  const t = applyLoadout(DEFAULT_TUNING, BOARDS.find((b) => b.id === board) ?? BOARDS[0]!, {}, 99, 2);
  return { t, c: compileLevel(ALL_LEVELS[0]!, t) };
}

/** One lip air with one gesture starting `delay` ticks after the launch (negative: before it). */
function trial(board: string, g: Gesture, delay: number, seed: number): Trial {
  const { t, c } = setup(board);
  const r: Rig = rig();
  r.c.setTuning(t);
  const wob = rng(seed);
  let st: SimState = createState(c, t);
  pdown(r.area, STEER, X0, Y0);
  let air = -1, landed: SimState | null = null;
  let fx = X0, fy = Y0;
  // a dry rider that would launch: ticks to the launch are found on the fly (the first lip air)
  const before = { spins: 0, flips: 0, grabs: 0 };
  for (let n = 0; n < 2000 && !landed && st.mode !== 'wiped'; n++) {
    if (st.mode === 'air' && st.launch === 'lip' && air < 0) { air = st.tick; before.spins = st.nSpins; before.flips = st.nFlips; before.grabs = st.nGrabs; }
    // pushes may start before the launch: anchor them on the tick the rider reaches the lip (unknown yet), so
    // negative delays use the dry launch tick of this board (same run up to the gesture)
    const k = air >= 0 ? st.tick - air - delay : st.tick - (LAUNCH.get(board) ?? 1e9) - delay;
    if (k >= 0) {
      const j = (): number => (wob() * 2 - 1) * 4; // a thumb wobbles a few pixels
      if (g.kind === 'flick' && k < g.frames) { fx += g.dir * g.speed; fy += j(); pmove(r.win, STEER, fx, fy); }
      else if (g.kind === 'circle' && k <= g.frames) {
        const a = -Math.PI / 2 - g.dir * (2 * Math.PI * k) / g.frames;
        fx = X0 + g.r * Math.cos(a) + j(); fy = Y0 + g.r + g.r * Math.sin(a) + j();
        pmove(r.win, STEER, fx, fy);
      } else if (g.kind === 'push' && k === 0) { fy = Y0 + g.dir * g.dist; fx = X0 + j(); pmove(r.win, STEER, fx, fy); }
      else if (g.kind === 'grab' && k === 0) pdown(r.pad, PAD, 40, 700);
    }
    r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
    r.c.setAir(st.launch, st.spin, st.flip);
    const was = st;
    st = step(st, quantize(r.tick()), t, c);
    if (was.mode === 'air' && was.launch === 'lip' && st.mode === 'ride') landed = st;
  }
  const e = landed ?? st;
  const res = { spins: e.nSpins - before.spins, flips: e.nFlips - before.flips, grabs: e.nGrabs - before.grabs, stumble: e.nStumble > 0, landed: !!landed };
  const ok = res.landed && !res.stumble && (g.kind === 'flick' || g.kind === 'circle' ? res.spins === 1 : g.kind === 'push' ? res.flips === 1 : res.grabs >= 1);
  return { ok, ...res };
}

/** Launch tick of the first lip air per board, holding the steering finger at X0 (dry run). */
const LAUNCH = new Map<string, number>();
function findLaunch(board: string): void {
  if (LAUNCH.has(board)) return;
  const { t, c } = setup(board);
  const r = rig();
  r.c.setTuning(t);
  let st = createState(c, t);
  pdown(r.area, STEER, X0, Y0);
  while (st.tick < 2000 && !(st.mode === 'air' && st.launch === 'lip')) {
    r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
    r.c.setAir(st.launch, st.spin, st.flip);
    st = step(st, quantize(r.tick()), t, c);
  }
  LAUNCH.set(board, st.tick);
}

/** Share of successes over both directions and `seeds` wobbles. */
function rate(board: string, mk: (dir: number) => Gesture, delay: number, seeds = 2): number {
  let ok = 0, n = 0;
  for (const dir of [-1, 1]) for (let s = 0; s < seeds; s++) { n++; if (trial(board, mk(dir), delay, 1000 * s + delay * 7 + dir + 3).ok) ok++; }
  return ok / n;
}

const pct = (x: number): string => `${Math.round(100 * x)}%`.padStart(5);
const DELAYS = [0, 4, 8, 12, 16, 20];

describe('thumb bots: how often a thumb lands each trick', () => {
  const BOARD = 'longboard';
  findLaunch(BOARD);
  const table: string[] = [];
  const head = `${''.padEnd(30)}${DELAYS.map((d) => `${Math.round(d * 1000 / 60)}ms`.padStart(7)).join('')}`;

  it('flick spin: a flick of 15 px a frame or faster (45 px in 50 ms) started 67 to 267 ms into a plain lip air lands', () => {
    table.push('Flick spin (steering thumb, sideways), by start after the launch', head);
    let floor = 1;
    for (const speed of [6, 10, 15, 22, 30]) {
      const row = DELAYS.map((d) => rate(BOARD, (dir) => ({ kind: 'flick', dir, speed, frames: 3 }), d));
      table.push(`  ${speed} px/frame x 3`.padEnd(30) + row.map((x) => pct(x).padStart(7)).join(''));
      if (speed >= 15) floor = Math.min(floor, ...row.slice(1, 5));
    }
    expect(floor).toBe(1);
  }, 600000);

  it('drawn circle: radius 25 to 60 px drawn in 10 to 20 frames, started up to 133 ms into the air, lands', () => {
    table.push('', 'Drawn circle (steering thumb), by start after the launch', head);
    let floor = 1;
    for (const r of [25, 40, 60]) for (const frames of [10, 14, 20, 28]) {
      const row = DELAYS.map((d) => rate(BOARD, (dir) => ({ kind: 'circle', dir, r, frames }), d));
      table.push(`  r ${r} px in ${frames} frames`.padEnd(30) + row.map((x) => pct(x).padStart(7)).join(''));
      if (frames <= 20) floor = Math.min(floor, ...row.slice(0, 3));
    }
    expect(floor).toBe(1);
  }, 600000);

  it('pushed flip: a push past the threshold from 50 ms before to 300 ms after the launch lands', () => {
    const delays = [-6, -3, 0, 3, 6, 12, 18];
    table.push('', `Pushed flip (steering thumb up or down; threshold ${D.flipPx} px), by start from the launch`,
      `${''.padEnd(30)}${delays.map((d) => `${Math.round(d * 1000 / 60)}ms`.padStart(7)).join('')}`);
    let floor = 1;
    for (const extra of [-10, 4, 14, 40]) {
      const dist = D.flipPx + extra;
      const row = delays.map((d) => rate(BOARD, (dir) => ({ kind: 'push', dir, dist }), d));
      table.push(`  ${dist} px`.padEnd(30) + row.map((x) => pct(x).padStart(7)).join(''));
      if (extra > 0) floor = Math.min(floor, ...row.slice(1));
    }
    expect(floor).toBe(1);
  }, 600000);

  it('pad grab: pressing the power pad any time in the first 330 ms of a lip air grabs', () => {
    table.push('', 'Pad grab (power pad held), by press after the launch', head);
    const row = DELAYS.map((d) => rate(BOARD, () => ({ kind: 'grab' }), d, 1));
    table.push('  hold'.padEnd(30) + row.map((x) => pct(x).padStart(7)).join(''));
    expect(Math.min(...row)).toBe(1);
    if (process.env.THUMBS_WRITE === '1') {
      fs.writeFileSync(path.join(__dirname, '../../docs/thumbs.txt'),
        `Thumb bots: success rate of each air trick by touch on a plain Sunset Cove lip air (longboard),\n` +
        `both directions, seeded wobble (written by THUMBS_WRITE=1 npx vitest run web/test/thumbs.test.ts).\n\n${table.join('\n')}\n`);
    }
  }, 600000);
});
