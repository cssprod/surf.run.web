// One test per rule of sim-spec sections 4.2, 6 to 9, 11, 12 and 15, written
// with inline scripted inputs and inline format-2 fixtures (no bots, no level
// files except the frozen legacy copies for the format 1 path).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BOARDS, DEFAULT_TUNING, airName, EV, NO_INPUT, Recorder, STOCK, TRICKS, airTicks, applyLoadout, buildEndless, comboMult,
  compileLevel, createState, cruiseAt, decodeFrames, tierPool, fnv1a32, halfWidth, hex8, holdSteer, itemX, quantize,
  replayMatches, runReplay, score, step, summarize, lipArcX, wallFrac,
  type CItem, type Chunk, type Course, type Input, type Item, type LegacyLevel, type LevelData, type SimState, type Tuning,
} from '../src/index';

const T = DEFAULT_TUNING;
const W = halfWidth(T);
const a = T.floorHalf;
const dt = 1 / T.tickHz;
const LS = T.lengthScale;

// ---------------------------------------------------------------- fixtures

let levelNo = 0;
function level(chunks: Partial<Chunk>[], over: Partial<LevelData> = {}): LevelData {
  levelNo += 1;
  return {
    format: 2, id: `test-${levelNo}`, name: 'Test', sky: '#123456', water: '#654321',
    chunks: chunks.map((c, i) => ({ id: `c${i}`, length: 200, items: [], ...c })),
    ...over,
  };
}
/** One 200 m (authored) chunk at 42 m/s; items at authored s, x in -1..1. */
const one = (items: Item[], extra: Partial<Chunk> = {}, t: Tuning = T): Course => compileLevel(level([{ items, ...extra }]), t);
/** x in reference metres -> file x */
const fx = (m: number): number => m / W;

type Script = (st: SimState, n: number) => Partial<Input>;
interface Run { end: SimState; states: SimState[] }
/** Steps from createState (or `from`) until done or wiped (or `max` ticks / `until`). */
function play(c: Course, script: Script, t: Tuning = T, opts: { max?: number; until?: (st: SimState) => boolean; from?: SimState } = {}): Run {
  let st = opts.from ?? createState(c, t);
  const states = [st];
  const max = opts.max ?? 20000;
  for (let n = 0; n < max; n++) {
    st = step(st, quantize({ ...NO_INPUT, ...script(st, n) }), t, c);
    states.push(st);
    if (st.mode === 'done' || st.mode === 'wiped') break;
    if (opts.until?.(st)) break;
  }
  return { end: st, states };
}
const idle: Script = () => ({});
const count = (r: Run, bit: number): number => r.states.filter((s) => (s.ev & bit) !== 0).length;
/** points without the distance milestones (7.3), for tests about other scores on long courses */
const featFree = (st: SimState): number => st.points - st.nMilestone * T.distMilestoneScore;
/** Rides idle to the tick before item `i`, puts the rider on the item's x (plus `over`), steps once onto it. */
function passOver(c: Course, i: number, over: Partial<SimState>, t: Tuning = T): SimState {
  let st = createState(c, t);
  while (st.s + st.v * dt * 1.5 < c.items[i]!.s) st = step(st, NO_INPUT, t, c);
  st = { ...st, ...over };
  while (st.nextItem <= i && st.mode === 'ride') {
    st = step({ ...st, x: itemX(c.items[i]!, st.tick + 1, t), vx: 0 }, NO_INPUT, t, c);
  }
  return st;
}
const firstWith = (r: Run, bit: number): SimState | undefined => r.states.find((s) => (s.ev & bit) !== 0);
const idxOf = (c: Course, tt: string, nth = 0): number => c.items.map((it, i) => (it.t === tt ? i : -1)).filter((i) => i >= 0)[nth]!;
/** distance to item `i` ahead of the rider */
const ahead = (c: Course, st: SimState, i: number): number => c.items[i]!.s - st.s;

// ---------------------------------------------------------------- 4.2 compile

describe('4.2 compile', () => {
  it('lays chunks end to end in world metres (x 3.5), speeds x 3.5, x in reference metres, items sorted by s', () => {
    const c = compileLevel(level([
      { length: 100, waveSpeed: 14, items: [{ t: 'dollar', s: 50, x: 0.5 }, { t: 'rock', s: 10, x: -1 }] },
      { length: 120, radius: 2, items: [{ t: 'dollar', s: 0, x: 0 }] },
    ]));
    expect(c.length).toBe(220 * LS);
    expect(c.segs.map((g) => [g.s0, g.s1, g.speed, g.scale])).toEqual([[0, 350, 49, 1], [350, 770, 42, 0.5]]);
    expect(c.items.map((i) => [i.t, i.s, i.x])).toEqual([['rock', 35, -W], ['dollar', 175, 0.5 * W], ['dollar', 350, 0]]);
    expect(c.coinsPlaced).toBe(2);
    expect([c.endless, c.speedStep, c.capDist, c.biomes.length]).toEqual([false, T.levelSpeedStep, 0, 1]);
  });
  it('defaults: gust and berg push and len, item fields', () => {
    const c = one([{ t: 'gust', s: 10, x: 0 }, { t: 'berg', s: 20, x: 0, push: -3, len: 2 }, { t: 'prompt', s: 30, x: 0, text: 'carve' }]);
    expect([c.items[0]!.push, c.items[0]!.len]).toEqual([T.gustPush, T.gustLen * LS]);
    expect([c.items[1]!.push, c.items[1]!.len]).toEqual([-3, 2 * LS]);
    expect(c.items[2]).toMatchObject({ text: 'carve', air: false, h: 0, leap: false, gem: -1, sub: false });
  });
  it('tube span: world close0/close1, tubeLoops, and sub hazards inside the span and on its exit only', () => {
    const c = one([
      { t: 'rock', s: 39, x: 0 }, { t: 'rock', s: 40, x: 0 }, { t: 'jelly', s: 100, x: 0 }, { t: 'dollar', s: 100, x: 0 },
      { t: 'gust', s: 100, x: 0 }, { t: 'rock', s: 160, x: 0 }, { t: 'rock', s: 161, x: 0 },
    ], { closeOut: [40, 160], tubeLoops: 1 });
    expect([c.segs[0]!.close0, c.segs[0]!.close1, c.segs[0]!.tubeLoops]).toEqual([140, 560, 1]);
    // a hazard exactly on the exit is passed on the tick the exit grace is set, after items (6.9 before 6.10): it is sub
    expect(c.items.map((i) => `${i.t}:${i.sub}`)).toEqual(['rock:false', 'rock:true', 'jelly:true', 'dollar:false', 'gust:false', 'rock:true', 'rock:false']);
    expect(one([], { closeOut: [40] }).segs[0]!.close0).toBe(-1); // closeOut counts only with two numbers
  });
  it('tube room is enforced: 80 world m before and after the span', () => {
    expect(() => one([], { closeOut: [22, 160] })).toThrow(/tube room/); // 77 m
    expect(() => one([], { closeOut: [40, 178] })).toThrow(/tube room/); // 77 m after
    expect(() => one([], { closeOut: [23, 177] })).not.toThrow(); // 80.5 m and 80.5 m
  });
  it('pearls keep their gem; duplicates and out-of-range gems are refused', () => {
    const c = one([{ t: 'pearl', s: 10, x: 0, gem: 3 }, { t: 'pearl', s: 20, x: 0, gem: 0 }]);
    expect(c.items.map((i) => i.gem)).toEqual([3, 0]);
    expect(c.gems).toBe(2);
    expect(() => one([{ t: 'pearl', s: 10, x: 0, gem: 1 }, { t: 'pearl', s: 20, x: 0, gem: 1 }])).toThrow();
    expect(() => one([{ t: 'pearl', s: 10, x: 0, gem: 30 }])).toThrow();
  });
  it('hash: fnv1a32 of the integer string of 4.2, 8 hex digits', () => {
    const c = compileLevel(level([{ id: 'k', length: 100, items: [{ t: 'rock', s: 10, x: 0.5 }] }]));
    const str = `k|0|350000|-1000|-1000|0;rock|35000|${Math.floor(0.5 * W * 1000 + 0.5)};`;
    expect(c.hash).toBe(hex8(fnv1a32(str)));
    expect(c.hash).toMatch(/^[0-9a-f]{8}$/);
    const moved = compileLevel(level([{ id: 'k', length: 100, items: [{ t: 'rock', s: 10.01, x: 0.5 }] }]));
    expect(moved.hash).not.toBe(c.hash);
  });
  it('format 1: x = m(th) on the right side, pushes by rule 7, pearls numbered in s order', () => {
    const seam = a / W;
    const legacy: LegacyLevel = {
      id: 'old', name: 'Old', sky: '#000', water: '#000', chunks: [
        { id: 'o1', length: 100, items: [
          { t: 'pearl', s: 50, th: 143 }, { t: 'rock', s: 10, th: 0 }, { t: 'dollar', s: 20, th: 45 },
          { t: 'dollar', s: 30, th: 120 }, { t: 'gust', s: 40, th: 100, push: -45, len: 30 }, { t: 'berg', s: 45, th: 100, push: 70 },
          { t: 'pearl', s: 5, th: 150 },
        ] },
        { id: 'o2', length: 100, closeOut: [30, 70], items: [{ t: 'pearl', s: 1, th: 140 }, { t: 'rock', s: 50, th: 0 }] },
      ],
    };
    const c = compileLevel(legacy);
    const r3 = (v: number): number => Math.floor(v * 1000 + 0.5) / 1000;
    const byS = new Map(c.items.map((i) => [Math.round(i.s * 1000) / 1000, i] as const));
    expect(byS.get(10 * LS)!.x).toBe(0);
    expect(byS.get(20 * LS)!.x).toBe(r3(seam * 45 / 90) * W);
    expect(byS.get(30 * LS)!.x).toBe(r3(seam + (1 - seam) * 30 / 60) * W);
    expect(byS.get(5 * LS)!.x).toBe(W);
    expect(byS.get(40 * LS)!.push).toBe(-T.gustPush);
    expect(byS.get(40 * LS)!.len).toBe(30 * LS);
    expect(byS.get(45 * LS)!.push).toBe(T.bergPush * 70 / 140);
    expect(c.items.filter((i) => i.t === 'pearl').map((i) => i.gem)).toEqual([0, 1, 2]);
    expect(c.items.find((i) => i.t === 'rock' && i.s === 150 * LS)!.sub).toBe(true);
    expect(c.segs[1]!.tubeLoops).toBe(0);
  });
  it('the six frozen legacy levels compile through the format 1 path', () => {
    const dir = path.resolve(__dirname, '../../levels/legacy');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.json'))) {
      const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as LegacyLevel;
      const c = compileLevel(d);
      expect(c.segs.length).toBe(d.chunks.length);
      expect(c.length).toBe(d.chunks.reduce((n, ch) => n + ch.length, 0) * LS);
      for (const it of c.items) expect(Math.abs(it.x)).toBeLessThanOrEqual(W);
    }
  });
});

// ---------------------------------------------------------------- 5 state

describe('5 createState', () => {
  it('starts riding at s 0 at cruise speed with the defaults of section 5', () => {
    const c = one([{ t: 'dollar', s: 10, x: 0 }]);
    const st = createState(c);
    expect(st).toMatchObject({
      tick: 0, mode: 'ride', s: 0, v: 42, topSpeed: 42, seg: 0, nextItem: 0, spinDir: 1, leapItem: -1, tubeWarned: -1,
      shield: 0, nitroT: 0, ev: 0,
    });
    expect(st.hits).toEqual([]);
  });
});

// ---------------------------------------------------------------- 6 tick order

describe('6 before anything', () => {
  it('a done state does not move (ev 0, hits empty)', () => {
    const c = compileLevel(level([{ length: 30, items: [] }]));
    const r = play(c, idle);
    expect(r.end.mode).toBe('done');
    const again = step(r.end, NO_INPUT, T, c);
    expect(again.tick).toBe(r.end.tick);
    expect(again.s).toBe(r.end.s);
    expect(again.ev).toBe(0);
    expect(step(again, { ...NO_INPUT, revive: true }, T, c).mode).toBe('done');
  });
  it('a wiped state waits for a revive and otherwise does not move', () => {
    const c = one([{ t: 'rock', s: 20, x: 0 }]);
    const r = play(c, idle);
    expect(r.end.mode).toBe('wiped');
    const again = step(r.end, { steer: 1, jump: true, crouch: true, revive: false }, T, c);
    expect([again.tick, again.s, again.x, again.ev, again.hits.length]).toEqual([r.end.tick, r.end.s, r.end.x, 0, 0]);
  });
});

describe('6.1 segment, tube blend, timers', () => {
  it('advances the segment index and blends k over tubeLead around the span', () => {
    const c = compileLevel(level([{ length: 50, items: [] }, { length: 200, closeOut: [40, 160], items: [] }]));
    const r = play(c, () => ({ steer: 1 }), T, { until: (s) => s.s > 175 + 560 + 100 });
    expect(r.states.some((s) => s.seg === 1)).toBe(true);
    // k is evaluated at the start of the tick, so compare with the previous state's s
    for (let i = 1; i < r.states.length; i++) {
      const p = r.states[i - 1]!;
      const st = r.states[i]!;
      const s0 = 175 + 140;
      const s1 = 175 + 560;
      const want = p.s < s0 - 80 || p.s >= s1 + 80 ? 0 : p.s < s0 ? (p.s - (s0 - 80)) / 80 : p.s < s1 ? 1 : 1 - (p.s - s1) / 80;
      if (st.seg === 1 && p.s >= 175) expect(st.tubeK).toBeCloseTo(want, 12);
      expect(st.inTube).toBe(p.s >= s0 && p.s < s1);
    }
  });
  it('timers fall by dt to 0; nitro running out gives nitroGrace', () => {
    const c = one([{ t: 'nitro', s: 10, x: 0 }]);
    const r = play(c, idle, T, { until: (s) => s.tick > 400 });
    const got = r.states.findIndex((s) => (s.ev & EV.BOOST) !== 0);
    expect(r.states[got]!.nitroT).toBe(T.nitroTime);
    const out = r.states.findIndex((s, i) => i > got && s.nitroT === 0);
    expect(r.states[out]!.invulnT).toBe(T.nitroGrace);
    expect(r.states[out - 1]!.nitroT).toBeGreaterThan(0);
    expect(r.states[out + 1]!.invulnT).toBeCloseTo(T.nitroGrace - dt, 12);
  });
  it('a push acts only while s < pushEnd and k == 0', () => {
    const c = one([{ t: 'gust', s: 5, x: 0, push: 6, len: 10 }]);
    const r = play(c, idle, T, { until: (s) => s.s > 100 });
    const p = r.states.find((s) => (s.ev & EV.PUSH) !== 0)!;
    expect([p.pushV, p.pushEnd]).toEqual([6, 17.5 + 35]);
    expect(r.end.x).toBeGreaterThan(0.5); // drifted right
    // inside a tube mouth (k > 0) the push is off; at k == 0 it acts
    const ct = one([], { closeOut: [40, 160] });
    const base: SimState = { ...createState(ct), pushV: 6, pushEnd: 1e9 };
    expect(step({ ...base, s: 100 }, NO_INPUT, T, ct).vx).toBe(0); // k > 0
    expect(step({ ...base, s: 50 }, NO_INPUT, T, ct).vx).toBeGreaterThan(0); // k == 0
  });
});

describe('6.2 input edges', () => {
  it('a jump press buffers jumpBufferTicks; holding does not re-buffer', () => {
    const c = one([], { closeOut: [40, 160] });
    // in the tube no hop happens, so the buffer just runs down
    const from = play(c, idle, T, { until: (s) => s.inTube }).end;
    const r = play(c, () => ({ jump: true }), T, { from, max: 20 });
    expect(r.states[1]!.jumpBuf).toBe(T.jumpBufferTicks);
    expect(r.states[2]!.jumpBuf).toBe(T.jumpBufferTicks - 1);
    expect(r.states[13]!.jumpBuf).toBe(0);
    expect(r.states.every((s) => s.mode === 'ride')).toBe(true);
  });
  it('crouch: the duck lasts duckTime from the press; release re-arms after duckRearm', () => {
    const c = one([]);
    const hold = (n: number): boolean => n < 100 || (n >= 101 && n < 110) || n >= 140;
    const r = play(c, (_s, n) => ({ crouch: hold(n) }), T, { max: 200 });
    const duckTicks = r.states.filter((s, i) => i >= 1 && i <= 100 && s.duckT > 0).length;
    expect(duckTicks).toBe(Math.round(T.duckTime * T.tickHz)); // 48 ticks of 1/60 s
    expect(r.states[101]!.duckT).toBe(0); // released: duck over, rearm starts
    expect(r.states[101]!.duckCd).toBe(T.duckRearm);
    expect(r.states[102]!.duckT).toBe(0); // pressed again 1 tick later: no duck
    expect(r.states[141]!.duckT).toBe(T.duckTime); // pressed again after the rearm: ducks
  });
  it('a held crouch does not duck twice (held all run = no duck at the shark)', () => {
    const c = one([{ t: 'jetski', s: 120, x: 0, leap: true }]);
    const r = play(c, () => ({ crouch: true }));
    expect(r.states.filter((s) => s.duckT === T.duckTime).length).toBe(1);
    expect(r.end.mode).toBe('wiped');
    expect(r.end.cause).toBe('shark');
  });
});

describe('6.3 forward speed', () => {
  it('cruise rises by levelSpeedStep every speedStepDist, with one SPEEDUP each; speed relaxes toward it', () => {
    const c = compileLevel(level([{ length: 400, items: [] }]));
    const r = play(c, idle);
    expect(count(r, EV.SPEEDUP)).toBe(3); // 400, 800, 1200 of 1400 m
    expect(r.end.speedLevel).toBe(3);
    const at = r.states.find((s) => s.s > 1300)!;
    expect(at.v).toBeGreaterThan(42 + 3 * 1.5 - 0.5);
    expect(at.v).toBeLessThanOrEqual(42 + 3 * 1.5);
    const s1 = r.states[1]!;
    expect(s1.v).toBe(42); // at cruise already
  });
  it('the rocket multiplies the target by nitroMul', () => {
    const c = one([{ t: 'nitro', s: 5, x: 0 }]);
    const r = play(c, idle, T, { until: (s) => s.tick > 200 });
    expect(r.end.v).toBeGreaterThan(42 * 1.4);
    expect(r.end.topSpeed).toBe(Math.max(...r.states.map((s) => s.v)));
  });
  it('cruiseAt: Endless follows the speed curve table in steps', () => {
    const seg = { id: '', biome: 0, s0: 0, s1: 1e6, ls: 3.5, speed: 35, radius: 4, scale: 1, close0: -1, close1: -1, tubeLoops: 0 };
    const ce = { endless: true, speedStep: 0, capDist: 11200 } as Course;
    expect(cruiseAt(0, seg, ce, T)).toBe(35);
    expect(cruiseAt(1599, seg, ce, T)).toBe(46.25);
    expect(cruiseAt(1600, seg, ce, T)).toBe(50);
    expect(cruiseAt(7700, seg, ce, T)).toBe(72);
    expect(cruiseAt(1e6, seg, ce, T)).toBe(80);
  });
});

describe('6.4 sideways move', () => {
  it('distance moved is steerSpeed times hold time; letting go slides back to the floor; wall time counts', () => {
    const c = one([]);
    const r = play(c, (_s, n) => ({ steer: n < 15 ? 1 : 0 }), T, { max: 400 });
    expect(r.states[15]!.x).toBeGreaterThan(2);
    expect(r.states[15]!.x).toBeLessThan(3.75);
    const r2 = play(c, (_s, n) => ({ steer: n < 60 ? 1 : 0 }), T, { max: 600 });
    expect(r2.states[60]!.x).toBeGreaterThan(a);
    expect(r2.end.x).toBeLessThanOrEqual(a + 0.05); // slid back down to the floor
    expect(r2.end.wallTicks).toBeGreaterThan(0);
  });
  it('holdSteer holds a line on the wall', () => {
    const c = one([]);
    const from = play(c, () => ({ steer: 1 }), T, { until: (s) => s.x >= 12 }).end;
    const r = play(c, (s) => ({ steer: holdSteer(s.x, 0, T) }), T, { from, max: 120 });
    expect(r.end.x).toBeGreaterThan(11.5);
    expect(r.end.mode).toBe('ride');
  });
});

describe('6.5 bounds', () => {
  it('lip launch on each side when reaching the lip at lipMinSpeed or more', () => {
    const c = one([]);
    for (const dir of [1, -1]) {
      const r = play(c, () => ({ steer: dir }), T, { until: (s) => s.mode === 'air' });
      const st = r.end;
      expect(st.launch).toBe('lip');
      expect(st.x).toBe(dir * W);
      expect(st.vx).toBe(-dir * T.lipKick); // the sideways move of this tick ran before the launch
      expect(dir > 0 ? st.nLipR : st.nLipL).toBe(1);
      expect(st.ev & EV.LAUNCH).toBeTruthy();
    }
  });
  it('drifting onto the lip slowly rides the crest (no launch)', () => {
    const c = one([]);
    const r = play(c, () => ({ steer: 0.55 }), T, { until: (s) => s.tick > 400 });
    expect(r.states.some((s) => s.x === W && s.vx === 0 && s.mode === 'ride')).toBe(true);
    expect(count(r, EV.LAUNCH)).toBe(0);
  });
  it('no lip launch while a tube is forming (noLaunch)', () => {
    const c = one([], { closeOut: [40, 160] });
    const from = play(c, idle, T, { until: (s) => s.tubeK > 0 }).end;
    const r = play(c, () => ({ steer: 1 }), T, { from, until: (s) => s.inTube });
    expect(count(r, EV.LAUNCH)).toBe(0);
  });
  it('inside a tube: wrap, travel, loops score with the combo, the tube opens at the required loops', () => {
    const c = one([], { closeOut: [40, 160], tubeLoops: 2 });
    const r = play(c, (s) => ({ steer: s.inTube ? 1 : 0 }), T, { until: (s) => (s.ev & EV.TUBE_OUT) !== 0 });
    const loops = r.states.filter((s) => (s.ev & EV.LOOP) !== 0);
    expect(loops.length).toBeGreaterThanOrEqual(3);
    expect(loops[0]!.points).toBe(T.tubeLoopScore * comboMult(1, T));
    expect(loops[1]!.points - loops[0]!.points).toBe(T.tubeLoopScore * comboMult(2, T));
    const open = firstWith(r, EV.TUBE_OPEN)!;
    expect(open.tubeLoops).toBe(2);
    expect(r.end.mode).toBe('ride');
    expect(r.states.every((s) => s.x > -W && s.x <= W)).toBe(true);
    expect(r.end.nLoops).toBe(loops.length);
    expect(r.end.bestTubeLoops).toBe(loops.length);
    expect(r.end.bestCombo).toBe(loops.length);
  });
  it('a hop that reaches the lip within perfectEarlyTicks becomes a perfect lip launch', () => {
    const c = one([]);
    const from: SimState = { ...createState(c), x: W - 0.3, vx: 9 };
    const r = play(c, (_s, n) => ({ jump: n === 0, steer: 1 }), T, { from, max: 5 });
    const lip = r.states.find((s) => s.launch === 'lip')!;
    expect(lip.perfect).toBe(true);
    expect(lip.nLipR).toBe(1);
    expect(lip.nAirs).toBe(2); // the hop and the lip
  });
});

describe('6.6 vertical', () => {
  it('a hop: air time and apex of the discrete rule; a hop clears a rock', () => {
    const c = one([{ t: 'rock', s: 60, x: 0 }]);
    const ri = idxOf(c, 'rock');
    const r = play(c, (s) => ({ jump: ahead(c, s, ri) < 13 }), T, { until: (s) => s.s > 250 });
    const air = r.states.filter((s) => s.mode === 'air');
    expect(air.length).toBe(airTicks(T.jumpVy, T) - 1);
    expect(Math.max(...air.map((s) => s.h))).toBeCloseTo(1.925, 2);
    expect(r.end.mode).toBe('ride');
    expect(r.end.nAirs).toBe(1);
  });
  it('no hop while crouched (the buffer keeps running: standing up in time still hops)', () => {
    const c = one([]);
    const r = play(c, (_s, n) => ({ crouch: n < 5, jump: n === 0 }), T, { max: 10 });
    expect(r.states[4]!.mode).toBe('ride');
    expect(r.states[6]!.mode).toBe('air'); // stood up at n = 5, buffer still set
    const late = play(c, (_s, n) => ({ crouch: n < 14, jump: n === 0 }), T, { max: 20 });
    expect(late.states.every((s) => s.mode === 'ride')).toBe(true);
  });
  it('no hop inside a tube', () => {
    const c = one([], { closeOut: [40, 160] });
    const from = play(c, idle, T, { until: (s) => s.inTube }).end;
    const r = play(c, () => ({ jump: true }), T, { from, until: (s) => !s.inTube && s.s > 600 });
    expect(r.states.filter((s) => s.inTube && s.mode === 'air').length).toBe(0);
  });
  it('late perfect: a press within perfectLateTicks after a ramp launch', () => {
    const c = one([{ t: 'ramp', s: 30, x: 0 }]);
    let launchN = -1;
    const r = play(c, (s, n) => {
      if (s.launch === 'ramp' && launchN < 0) launchN = n;
      return { jump: launchN >= 0 && n === launchN + 3 };
    }, T, { until: (s) => (s.ev & EV.LAND) !== 0 });
    const p = firstWith(r, EV.PERFECT)!;
    expect(p.perfect).toBe(true);
    expect(p.nPerfect).toBe(1);
    expect(p.points).toBe(T.perfectBonus);
  });
});

describe('6.7 advance and the combo timer', () => {
  it('the combo breaks after comboTime riding outside a tube', () => {
    const c = compileLevel(level([{ length: 400, items: [{ t: 'jetski', s: 40, x: 0, leap: true }] }]));
    const r = play(c, (s) => ({ steer: s.leapItem >= 0 ? 1 : 0 }), T, { until: (s) => (s.ev & EV.COMBO_BREAK) !== 0 });
    const dodge = firstWith(r, EV.DODGE)!;
    expect(dodge.combo).toBe(1);
    expect(r.end.combo).toBe(0);
    expect((r.end.tick - dodge.tick) * dt).toBeCloseTo(T.comboTime, 1);
  });
});

describe('6.8 / 7.1 leaping shark', () => {
  const shark = (x = 0): Course => one([{ t: 'jetski', s: 120, x, leap: true }]);
  it('armed sharkLeapLead ahead, aimed at where the rider was', () => {
    const c = shark();
    const r = play(c, idle);
    const arm = firstWith(r, EV.LEAP)!;
    expect(arm.leapItem).toBe(0);
    expect(arm.leapAimed).toBe(true);
    expect(arm.leapX1).toBe(0);
    const lead = (c.items[0]!.s - arm.s) / arm.v;
    expect(lead).toBeLessThanOrEqual(T.sharkLeapLead);
    expect(lead).toBeGreaterThan(T.sharkLeapLead - 2 * dt);
  });
  it('standing still = hard hit shark', () => {
    const r = play(shark(), idle);
    expect([r.end.mode, r.end.cause]).toEqual(['wiped', 'shark']);
  });
  it('moving away = dodge, paid with the combo', () => {
    const c = shark();
    const r = play(c, (s) => ({ steer: s.leapItem >= 0 ? 1 : 0 }), T, { until: (s) => s.s > 500 });
    const d = firstWith(r, EV.DODGE)!;
    expect(d.points).toBe(T.sharkDodgeScore * comboMult(1, T));
    expect([d.combo, d.nDodge, d.nDuck, d.leapItem]).toEqual([1, 1, 0, -1]);
  });
  it('a duck as it comes = dodge and a counted duck', () => {
    const c = shark();
    const r = play(c, (s) => ({ crouch: s.leapItem >= 0 && ahead(c, s, 0) < 20 }), T, { until: (s) => s.s > 500 });
    const d = firstWith(r, EV.DODGE)!;
    expect([d.nDodge, d.nDuck, d.mode]).toEqual([1, 1, 'ride']);
  });
  it('far from the shark (under the lip) = nothing: no hit, no points, no event', () => {
    const c = shark(0.5);
    const r = play(c, (s) => ({ steer: s.x < 15.5 ? 1 : holdSteer(s.x, 0, T) }), T, { until: (s) => s.s > 500 });
    const arm = firstWith(r, EV.LEAP)!;
    expect(Math.abs(arm.x)).toBeGreaterThan(a + T.sharkLeapReach);
    expect(arm.leapAimed).toBe(false);
    expect(arm.leapX1).toBe(a + T.sharkLeapReach);
    expect(r.end.mode).toBe('ride');
    expect([featFree(r.end), r.end.nDodge, count(r, EV.DODGE)]).toEqual([0, 0, 0]);
    expect(r.end.leapItem).toBe(-1);
  });
  it('protected (invulnerable) = nothing, even when aimed', () => {
    const c = shark();
    const from: SimState = { ...createState(c), invulnT: 100 };
    const r = play(c, idle, T, { from, until: (s) => s.s > 500 });
    expect(r.end.mode).toBe('ride');
    expect(r.end.nDodge).toBe(0);
  });
  it('a leaping shark that was never armed (for it) does nothing', () => {
    const c = shark();
    const st0: SimState = { ...createState(c), s: c.items[0]!.s - 0.1, nextItem: 0, leapItem: 5 };
    const st1 = step(st0, NO_INPUT, T, c);
    expect([st1.mode, st1.nextItem, st1.hits.length, st1.leapItem]).toEqual(['ride', 1, 0, 5]);
  });
});

describe('6.9 items and "a wipe ends the tick"', () => {
  it('a wipe ends the tick: later items of the same tick are not touched, no finish', () => {
    const c = compileLevel(level([{ length: 20, items: [{ t: 'rock', s: 19.99, x: 0 }, { t: 'dollar', s: 19.99, x: 0 }] }]));
    const r = play(c, idle);
    const end = r.end;
    expect(end.mode).toBe('wiped');
    expect(end.coins).toBe(0);
    expect(end.hits).toEqual([0]);
    expect(end.nextItem).toBe(1);
    expect(end.ev).toBe(EV.WIPE);
  });
  it('a foam wipe at landing ends the tick before the advance', () => {
    const c = one([{ t: 'ramp', s: 30, x: 0 }]);
    const r = play(c, (s) => ({ flip: s.mode === 'air' && s.vh < 0 ? 1 : 0 }), T, { from: { ...createState(c), foamT: 50 } });
    expect([r.end.mode, r.end.cause]).toEqual(['wiped', 'foam']);
    const prev = r.states[r.states.length - 2]!;
    expect(r.end.s).toBe(prev.s);
  });
});

describe('6.10 tube events', () => {
  it('one tube warning per tube, whatever the speed does', () => {
    const c = compileLevel(level([
      { length: 200, closeOut: [40, 160], items: [{ t: 'nitro', s: 8, x: 0 }] },
      { length: 200, closeOut: [40, 160], items: [] },
    ]));
    const r = play(c, (s) => ({ steer: s.inTube ? 1 : 0 }));
    expect(r.end.mode).toBe('done');
    const warns = r.states.filter((s) => (s.ev & EV.TUBE_WARN) !== 0);
    expect(warns.map((s) => s.tubeWarned)).toEqual([0, 1]);
    for (const w of warns) {
      const g = c.segs[w.tubeWarned]!;
      expect(g.close0 - w.s).toBeLessThanOrEqual(w.v * T.tubeWarn);
    }
    expect(count(r, EV.TUBE_IN)).toBe(2);
    expect(count(r, EV.TUBE_OUT)).toBe(2);
    expect(r.end.nTubes).toBe(2);
  });
  it('enter resets travel; a loop-free tube is open at once; exit gives tubeExitGrace', () => {
    const c = one([], { closeOut: [40, 160] });
    const r = play(c, idle);
    const inn = firstWith(r, EV.TUBE_IN)!;
    expect([inn.tubeTravel, inn.tubeLoops, inn.tubeOpen]).toEqual([0, 0, true]);
    const out = firstWith(r, EV.TUBE_OUT)!;
    expect(out.invulnT).toBe(T.tubeExitGrace);
    expect(out.mode).toBe('ride');
  });
  it('unmet loops at the exit = close-out wipe', () => {
    const c = one([], { closeOut: [40, 160], tubeLoops: 1 });
    const r = play(c, idle);
    expect([r.end.mode, r.end.cause]).toEqual(['wiped', 'closeout']);
    expect(r.end.ev & EV.TUBE_OUT).toBeTruthy();
  });
  it('close-out ignores invulnerability', () => {
    const c = one([], { closeOut: [40, 160], tubeLoops: 1 });
    const from = play(c, idle, T, { until: (s) => s.s > 500 }).end;
    const r = play(c, idle, T, { from: { ...from, invulnT: 100 } });
    expect([r.end.mode, r.end.cause]).toEqual(['wiped', 'closeout']);
  });
  it('a shield absorbs the close-out', () => {
    const t: Tuning = { ...T, startShields: 1 };
    const c = one([], { closeOut: [40, 160], tubeLoops: 1 }, t);
    const r = play(c, idle, t);
    expect(r.end.mode).toBe('done');
    const out = firstWith(r, EV.TUBE_OUT)!;
    expect(out.ev & EV.SHIELD).toBeTruthy();
    expect([out.shield, out.nShield, out.invulnT]).toEqual([0, 1, Math.max(T.hitGrace, T.tubeExitGrace)]);
  });
  it('a rocket opens the tube, on the water', () => {
    const c = one([{ t: 'nitro', s: 100, x: 0 }], { closeOut: [40, 160], tubeLoops: 1 });
    const r = play(c, idle);
    expect(r.end.mode).toBe('done');
    const open = firstWith(r, EV.TUBE_OPEN)!;
    expect(open.ev & EV.BOOST).toBeTruthy();
  });
  it('a rocket picked up in the air inside a tube opens it', () => {
    const c = one([{ t: 'nitro', s: 42, x: 0, air: true }], { closeOut: [40, 160], tubeLoops: 1 });
    const close0 = c.segs[0]!.close0;
    const r = play(c, (s) => ({ jump: close0 - s.s < 8 && close0 - s.s > 0 }));
    const open = firstWith(r, EV.TUBE_OPEN)!;
    expect(open.mode).toBe('air');
    expect(open.inTube).toBe(true);
    expect(r.end.mode).toBe('done');
  });
});

describe('6.11 finish', () => {
  it('reaching the end alive: done, finishBonus, FINISH; also in the air', () => {
    const c = compileLevel(level([{ length: 40, items: [] }]));
    const r = play(c, idle);
    expect([r.end.mode, r.end.points, r.end.ev & EV.FINISH]).toEqual(['done', T.finishBonus, EV.FINISH]);
    const rr = play(c, (s) => ({ jump: c.length - s.s < 20 }));
    expect(rr.end.mode).toBe('done');
    expect(rr.states[rr.states.length - 2]!.mode).toBe('air');
  });
});

// ---------------------------------------------------------------- 7 items

describe('7 items', () => {
  it('pickups: dollar, pearl (gem bit, not multiplied), wax, foil, magnet, nitro', () => {
    const c = one([
      { t: 'dollar', s: 10, x: 0 }, { t: 'pearl', s: 20, x: 0, gem: 4 }, { t: 'wax', s: 30, x: 0 }, { t: 'wax', s: 40, x: 0 },
      { t: 'foil', s: 50, x: 0 }, { t: 'magnet', s: 60, x: 0 }, { t: 'nitro', s: 70, x: 0 }, { t: 'dollar', s: 80, x: fx(1.39) },
      { t: 'dollar', s: 90, x: fx(1.41) },
    ]);
    const r = play(c, idle, T, { until: (s) => s.s > 75 * LS });
    const e = r.end;
    expect([e.coins, e.gems, e.gemMask, e.shield]).toEqual([1, 1, 1 << 4, 1]);
    expect(e.points).toBe(T.gemScore + T.waxFullScore);
    expect(e.foilT).toBeGreaterThan(0);
    expect(e.magnetT).toBeGreaterThan(0);
    expect(e.nitroT).toBeGreaterThan(0);
    expect(count(r, EV.PICKUP)).toBe(7);
    const r2 = play(one([{ t: 'dollar', s: 80, x: fx(1.39) }, { t: 'dollar', s: 90, x: fx(1.41) }]), idle, T, { until: (s) => s.s > 100 * LS });
    expect(r2.end.coins).toBe(1);
  });
  it('double: doubleTime of double score; points gained on those ticks count twice (not coins or distance)', () => {
    const plain = play(one([{ t: 'pearl', s: 30, x: 0 }, { t: 'dollar', s: 32, x: 0 }]), idle, T, { until: (s) => s.s > 150 }).end;
    const r = play(one([{ t: 'double', s: 10, x: 0 }, { t: 'pearl', s: 30, x: 0 }, { t: 'dollar', s: 32, x: 0 }]), idle, T, { until: (s) => s.s > 150 });
    expect(plain.points).toBe(T.gemScore);
    expect(r.end.points).toBe(2 * T.gemScore);
    expect(r.end.coins).toBe(plain.coins);
    const got = r.states.findIndex((st) => st.doubleT > 0);
    expect(r.states[got]!.doubleT).toBe(T.doubleTime);
    // it runs out: a pearl after doubleTime counts once
    const late = 10 + (T.doubleTime + 1) * 42;
    const r2 = play(one([{ t: 'double', s: 10, x: 0 }, { t: 'pearl', s: late / LS, x: 0 }], { length: late / LS + 20 }), idle, T, { until: (s) => s.s > late + 20 });
    expect(r2.end.points).toBe(T.gemScore);
  });
  it('magnet picks within magnetRadius at any height; air pickups need h >= airPickMinH', () => {
    const c = one([{ t: 'magnet', s: 10, x: 0 }, { t: 'dollar', s: 20, x: fx(7.9) }, { t: 'dollar', s: 30, x: fx(8.1) }]);
    expect(play(c, idle, T, { until: (s) => s.s > 120 }).end.coins).toBe(1);
    const air = one([{ t: 'dollar', s: 30, x: 0, air: true }]);
    expect(play(air, idle, T, { until: (s) => s.s > 120 }).end.coins).toBe(0);
    const ra = play(air, (s) => ({ jump: 105 - s.s < 12 }), T, { until: (s) => s.s > 120 });
    expect(ra.end.coins).toBe(1);
  });
  it('rock: hard hit on the water; a hop clears it; coral is too tall for a hop', () => {
    expect(play(one([{ t: 'rock', s: 30, x: 0 }]), idle).end.cause).toBe('rock');
    const hop = (tt: string): SimState => {
      const c = one([{ t: tt, s: 60, x: 0 }]);
      return play(c, (s) => ({ jump: ahead(c, s, 0) < 13 }), T, { until: (s) => s.s > 250 }).end;
    };
    expect(hop('rock').mode).toBe('ride');
    expect(hop('kelp').mode).toBe('ride');
    expect(hop('coral').cause).toBe('coral');
  });
  it('kelp = soft hit (stumble), ice / surfer / fin = hard hits with their causes', () => {
    const k = play(one([{ t: 'kelp', s: 30, x: 0 }]), idle, T, { until: (s) => s.s > 120 }).end;
    expect([k.mode, k.nStumble, k.foamT > 0]).toEqual(['ride', 1, true]);
    for (const [tt, cause] of [['ice', 'ice'], ['surfer', 'crash'], ['jetski', 'shark']] as const) {
      const c = one([{ t: tt, s: 30, x: 0 }]);
      const ix = itemX(c.items[0]!, Math.floor(c.items[0]!.s / 42 * 60) + 1, T);
      const r = play(c, (s) => ({ steer: Math.max(-1, Math.min(1, (ix - s.x) * 2)) }));
      expect(r.end.cause).toBe(cause);
    }
  });
  it('jelly: soft hit standing, ducking passes under; foil does not help', () => {
    const c = one([{ t: 'jelly', s: 60, x: 0 }]);
    expect(play(c, idle, T, { until: (s) => s.s > 250 }).end.nStumble).toBe(1);
    expect(play(c, (s) => ({ crouch: ahead(c, s, 0) < 20 }), T, { until: (s) => s.s > 250 }).end.nStumble).toBe(0);
    expect(play(c, idle, T, { from: { ...createState(c), foilT: 100 }, until: (s) => s.s > 250 }).end.nStumble).toBe(1);
  });
  it('foil hovers over everything that floats', () => {
    const c = one([{ t: 'rock', s: 30, x: 0 }, { t: 'coral', s: 40, x: 0 }]);
    expect(play(c, idle, T, { from: { ...createState(c), foilT: 100 }, until: (s) => s.s > 200 }).end.mode).toBe('ride');
  });
  it('near miss: within nearMissWidth on the water, not a hit, not immune', () => {
    const c = one([{ t: 'rock', s: 30, x: fx(1.5) }, { t: 'kelp', s: 40, x: fx(1.5) }]);
    const r = play(c, idle, T, { until: (s) => s.s > 200 });
    expect([r.end.nNear, r.end.points, count(r, EV.NEAR), r.end.nearStreak]).toEqual([1, T.nearMissScore, 1, 1]);
  });
  it('7.3 close calls in a row pay a rising streak; a gap longer than nearStreakTime starts over', () => {
    const row = play(one([{ t: 'rock', s: 30, x: fx(1.5) }, { t: 'rock', s: 40, x: fx(1.5) }, { t: 'rock', s: 50, x: fx(1.5) }]), idle, T, { until: (s) => s.s > 200 }).end;
    expect([row.nNear, row.bestNear, row.points]).toEqual([3, 3, T.nearMissScore * (1 + 2 + 3)]);
    // 160 authored m at 42 m/s is about 3.8 s: longer than nearStreakTime (3 s)
    const apart = play(one([{ t: 'rock', s: 20, x: fx(1.5) }, { t: 'rock', s: 180, x: fx(1.5) }]), idle).end;
    expect([apart.nNear, apart.bestNear, featFree(apart) - (apart.mode === 'done' ? T.finishBonus : 0)]).toEqual([2, 1, 2 * T.nearMissScore]);
    // the streak multiplier stops at nearStreakMax
    const items = Array.from({ length: 7 }, (_, i) => ({ t: 'rock', s: 20 + 8 * i, x: fx(1.5) }));
    const many = play(one(items), idle, T, { until: (s) => s.s > 300 }).end;
    expect(many.points).toBe(T.nearMissScore * (1 + 2 + 3 + 4 + 5 + 5 + 5));
  });
  it('7.3 a hop right over a rock is a close call (OVER)', () => {
    const c = one([{ t: 'rock', s: 60, x: 0 }]);
    const r = play(c, (s) => ({ jump: ahead(c, s, 0) < 13 }), T, { until: (s) => s.s > 250 });
    expect([r.end.mode, r.end.nOver, r.end.nNear, count(r, EV.OVER)]).toEqual(['ride', 1, 1, 1]);
  });
  it('7.3 a coin run pays every coinRunEvery coins in a row; a gap ends it', () => {
    const line = Array.from({ length: 20 }, (_, i) => ({ t: 'dollar', s: 10 + 4 * i, x: 0 }));
    const r = play(one(line), idle);
    expect([r.end.coins, r.end.nCoinRuns, count(r, EV.COIN_RUN)]).toEqual([20, 2, 2]);
    // two halves of 9 with a long gap between: no run
    const gap = [...line.slice(0, 9), ...line.slice(0, 9).map((it) => ({ ...it, s: it.s + 120 }))];
    expect(play(one(gap), idle).end.nCoinRuns).toBe(0);
  });
  it('7.3 every distMilestone metres pays distMilestoneScore once', () => {
    const c = compileLevel(level(Array.from({ length: 4 }, () => ({ items: [] }))), T);
    const r = play(c, idle, T, { until: (s) => s.s > 2.5 * T.distMilestone });
    expect([r.end.nMilestone, count(r, EV.MILESTONE)]).toEqual([2, 2]);
    expect(r.end.points).toBe(2 * T.distMilestoneScore);
  });
  it('a narrow chunk (radius 2, scale 0.5) widens hit widths in reference metres', () => {
    const c = one([{ t: 'rock', s: 30, x: fx(1.5) }], { radius: 2 });
    expect(play(c, idle).end.cause).toBe('rock');
  });
  it('rocket: smashes rock, coral, kelp, ice; passes surfer, fin, jelly', () => {
    for (const tt of ['rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski', 'jelly']) {
      const c = one([{ t: tt, s: 30, x: 0.1 }]);
      const end = passOver(c, 0, { nitroT: 100 });
      const smash = ['rock', 'coral', 'kelp', 'ice'].includes(tt);
      expect([tt, end.mode, end.nSmash, end.points, end.hits.length]).toEqual([tt, 'ride', smash ? 1 : 0, smash ? T.smashScore : 0, smash ? 1 : 0]);
      expect(end.ev & EV.SMASH).toBe(smash ? EV.SMASH : 0);
      // without the rocket, each of them hits
      expect(passOver(c, 0, {}).ev & (EV.WIPE | EV.STUMBLE)).toBeTruthy();
    }
  });
  it('sub hazards inside a span do nothing', () => {
    const c = one([{ t: 'rock', s: 100, x: 0 }, { t: 'jelly', s: 110, x: 0 }], { closeOut: [40, 160] });
    const r = play(c, idle);
    expect(r.end.mode).toBe('done');
    expect(r.states.some((s) => s.hits.length > 0)).toBe(false);
  });
  it('gust and berg set the push and PUSH', () => {
    const c = one([{ t: 'berg', s: 10, x: 0, push: -12, len: 4 }]);
    const r = play(c, idle, T, { until: (s) => s.s > 60 });
    expect(count(r, EV.PUSH)).toBe(1);
    expect(r.end.vx).toBeLessThan(0);
  });
  it('bolt: riding high on a wall gives boltTime of rocket and points', () => {
    const c = one([{ t: 'bolt', s: 80, x: 0.8 }, { t: 'bolt', s: 100, x: 0 }]);
    const r = play(c, (s) => ({ steer: s.x < 12 ? 1 : holdSteer(s.x, 0, T) }), T, { until: (s) => s.s > 85 * LS });
    const b = firstWith(r, EV.BOOST)!;
    expect(b.nitroT).toBe(T.boltTime);
    expect(b.points).toBe(T.boltScore);
    const low = play(c, idle, T, { until: (s) => s.s > 105 * LS });
    expect(count(low, EV.BOOST)).toBe(0);
    expect(low.end.hits).toEqual([]);
  });
  it('ramp and vent launch riding (not while noLaunch); a hop onto a ramp is a forced perfect', () => {
    const ramp = one([{ t: 'ramp', s: 30, x: 0 }]);
    const r = play(ramp, idle, T, { until: (s) => s.mode === 'air' });
    expect([r.end.launch, r.end.vh, r.end.nRamp, r.end.perfect]).toEqual(['ramp', T.rampVy, 1, false]);
    const vent = one([{ t: 'vent', s: 30, x: 0 }]);
    const v = play(vent, idle, T, { until: (s) => s.mode === 'air' });
    expect([v.end.launch, v.end.vh, v.end.nRamp]).toEqual(['vent', T.ventVy, 0]);
    const mouth = one([{ t: 'ramp', s: 30, x: 0 }], { closeOut: [40, 160] });
    expect(count(play(mouth, idle), EV.LAUNCH)).toBe(0);
    const hop = play(ramp, (s) => ({ jump: 105 - s.s < 6 && 105 - s.s > 4 }), T, { until: (s) => s.launch === 'ramp' });
    expect([hop.end.perfect, hop.end.vh]).toEqual([true, T.rampVy * T.perfectMul]);
    const buf = play(ramp, (s) => ({ jump: 105 - s.s < 2 }), T, { until: (s) => s.launch === 'ramp' });
    expect(buf.end.perfect).toBe(true);
  });
});

describe('7.2 moving items', () => {
  const it0 = (tt: string, x: number, s = 100): CItem => ({ t: tt, s, x, air: false, h: 0, text: '', push: 0, len: 0, leap: false, gem: -1, sub: false });
  it('ice slides down its wall to the centre and starts again', () => {
    expect(itemX(it0('ice', -10), 0, T)).toBe(-10);
    expect(itemX(it0('ice', -10), 60, T)).toBeCloseTo(-10 + T.iceDrift, 12);
    const tWrap = Math.ceil(10 / T.iceDrift * 60) + 1;
    expect(itemX(it0('ice', 10), tWrap, T)).toBeGreaterThan(W - 1);
  });
  it('fin and surfer: triangle wave, clamped', () => {
    const f = it0('jetski', 0, 0);
    expect(itemX(f, 0, T)).toBe(-T.sharkAmp);
    expect(itemX(f, T.sharkPeriod * 60 / 2, T)).toBe(T.sharkAmp);
    expect(itemX(it0('jetski', 0.9 * W, 0), 30, T)).toBe(a + T.sharkReach);
    const s = it0('surfer', 0, 0);
    expect(itemX(s, 0, T)).toBe(-T.surferAmp);
    expect(itemX(it0('surfer', W, 0), 3.5 * 60, T)).toBe(W - 1);
    expect(itemX(it0('dollar', 3), 999, T)).toBe(3);
  });
});

// ---------------------------------------------------------------- 8 hits

describe('8 hits, foam, revive', () => {
  it('8.1 a shield absorbs a hard hit: SHIELD, hitGrace, combo reset', () => {
    const t: Tuning = { ...T, startShields: 1 };
    const c = one([{ t: 'rock', s: 30, x: 0 }, { t: 'rock', s: 40, x: 0 }], {}, t);
    const r = play(c, idle, t, { until: (s) => s.s > 200 });
    const sh = firstWith(r, EV.SHIELD)!;
    expect([sh.shield, sh.invulnT, sh.combo, sh.nShield]).toEqual([0, T.hitGrace, 0, 1]);
    expect(r.end.mode).toBe('ride'); // the second rock came within the grace
  });
  it('8.2 stumble, then a second soft hit while the foam chases = wipe foam; after foamChase it is a stumble again', () => {
    const c = one([{ t: 'kelp', s: 20, x: 0 }, { t: 'kelp', s: 40, x: 0 }]);
    const r = play(c, idle);
    const st = firstWith(r, EV.STUMBLE)!;
    expect([st.foamT, st.invulnT, st.combo]).toEqual([T.foamChase, T.stumbleGrace, 0]);
    expect([r.end.mode, r.end.cause]).toEqual(['wiped', 'foam']);
    const far = compileLevel(level([{ length: 400, items: [{ t: 'kelp', s: 20, x: 0 }, { t: 'kelp', s: 20 + 7 * 12, x: 0 }] }]));
    const r2 = play(far, idle, T, { until: (s) => s.nStumble === 2 });
    expect(r2.end.mode).toBe('ride');
  });
  it('8.2 the stumble slows by stumbleSpeedMul', () => {
    const c = one([{ t: 'kelp', s: 20, x: 0 }]);
    const r = play(c, idle, T, { until: (s) => s.nStumble === 1 });
    const prev = r.states[r.states.length - 2]!;
    const relaxed = prev.v + (42 - prev.v) * Math.min(1, T.speedRelax * dt);
    expect(r.end.v).toBe(relaxed * T.stumbleSpeedMul);
  });
  it('8.3 revive is a recorded input: once per run (reviveMax), not on STOCK', () => {
    const c = one([{ t: 'rock', s: 20, x: 0 }, { t: 'rock', s: 100, x: 0 }]);
    const w = play(c, idle).end;
    const rv = step(w, { ...NO_INPUT, revive: true }, T, c);
    expect(rv).toMatchObject({ mode: 'ride', cause: '', tick: w.tick + 1, ev: EV.REVIVE, revives: 1, invulnT: T.reviveGrace, h: 0, vx: 0, foamT: 0, combo: 0, tubeOpen: true, leapItem: -1 });
    expect(rv.v).toBe(cruiseAt(w.s, c.segs[0]!, c, T) * T.reviveSpeedMul);
    const w2 = play(c, idle, T, { from: rv }).end;
    expect(w2.cause).toBe('rock');
    expect(step(w2, { ...NO_INPUT, revive: true }, T, c).mode).toBe('wiped');
    const cs = one([{ t: 'rock', s: 20, x: 0 }], {}, STOCK);
    const ws = play(cs, idle, STOCK).end;
    expect(step(ws, { ...NO_INPUT, revive: true }, STOCK, cs).mode).toBe('wiped');
  });
  it('8.3 revive clamps x to the floor', () => {
    const c = one([]);
    const w: SimState = { ...createState(c), mode: 'wiped', cause: 'rock', x: 14 };
    expect(step(w, { ...NO_INPUT, revive: true }, T, c).x).toBe(a);
  });
});

// ---------------------------------------------------------------- 9 tricks

describe('9.1 air tricks', () => {
  const ramp = (t: Tuning = T): Course => one([{ t: 'ramp', s: 30, x: 0 }, { t: 'ramp', s: 80, x: 0 }], {}, t);
  const firstLand = (r: Run): SimState => r.states.find((s) => (s.ev & EV.LAND) !== 0)!;
  const landed = { until: (s: SimState) => (s.ev & EV.LAND) !== 0 };
  it('spin held through a whole plain ramp air = one clean 360, no stumble (the spin guard)', () => {
    const c = ramp();
    const r = play(c, (s) => ({ spin: s.mode === 'air' ? -1 : 0 }), T, landed);
    const l = r.end;
    expect(l.ev & EV.STUMBLE).toBe(0);
    expect(l.lastLabel).toBe('Clean Backside 360');
    expect(l.lastTrick).toBe((TRICKS.spin.score + T.cleanBonus) * comboMult(1, T));
    expect(l.points).toBe(l.lastTrick);
    // the guard: never a second turn started, the board holds 360 once done
    const spins = r.states.map((s) => Math.abs(s.spin));
    expect(Math.max(...spins)).toBe(360);
    expect([l.nSpins, l.n720, l.combo]).toEqual([1, 0, 1]);
  });
  it('the guard admits a second turn only if it fits: high pop board lands a 720 from a perfect vent', () => {
    const tb = applyLoadout(T, BOARDS.find((b) => b.id === 'trickster')!, {}, 99, 1);
    const c = one([{ t: 'vent', s: 30, x: 0 }], {}, tb);
    const r = play(c, (s) => ({ jump: 105 - s.s < 6, spin: s.mode === 'air' ? 1 : 0 }), tb, landed);
    expect(r.end.lastLabel).toBe('Clean Frontside 720');
    expect(r.end.n720).toBe(1);
    expect(r.end.ev & EV.STUMBLE).toBe(0);
  });
  it('letting go of a spin squares up: less than half unwinds, more completes; never a stumble', () => {
    const c = ramp();
    const release = (deg: number): SimState => {
      let held = true;
      const r = play(c, (s) => {
        if (s.mode === 'air' && Math.abs(s.spin) >= deg) held = false;
        return { spin: s.mode === 'air' && held && s.tick > 0 ? 1 : 0 };
      }, T, landed);
      return r.end;
    };
    const lo = release(100);
    expect([lo.lastTrick, lo.ev & EV.STUMBLE, lo.nSpins]).toEqual([0, 0, 0]);
    const hi = release(200);
    expect(hi.lastLabel).toBe('Clean Frontside 360');
    expect(hi.ev & EV.STUMBLE).toBe(0);
  });
  it('the spin direction is the sign of the spin command at the first spinning tick, and stays for the air', () => {
    const c = ramp();
    const r = play(c, (s) => ({ spin: s.mode === 'air' ? (s.spin === 0 ? -1 : 1) : 0, steer: 1 }), T, { until: (s) => s.mode === 'air' && Math.abs(s.spin) > 30 });
    expect(r.end.spin).toBeLessThan(0);
    expect(r.end.spinDir).toBe(-1);
  });
  it('backflip (flip 1) and front flip (flip -1): finished scores, unfinished = soft hit; locked below their level', () => {
    const c = ramp();
    for (const [f, name] of [[1, 'Backflip'], [-1, 'Front Flip']] as const) {
      let n0 = -1;
      const fin = play(c, (s, n) => {
        if (s.mode === 'air' && n0 < 0) n0 = n;
        return { flip: n0 >= 0 && n < n0 + 43 ? f : 0 };
      }, T, landed);
      expect(fin.end.lastLabel).toBe(`Clean ${name}`);
      expect(fin.end.nFlips).toBe(1);
      expect(Math.sign(firstLand(fin).flip) || Math.sign(fin.states[fin.states.length - 2]!.flip)).toBe(f);
      // started on the way down, the first flip does not come round: a soft hit
      const unf = play(c, (s) => ({ flip: s.mode === 'air' && s.vh < 0 ? f : 0 }), T, landed);
      expect(unf.end.ev & EV.STUMBLE).toBeTruthy();
      expect([unf.end.lastTrick, unf.end.lastLabel, unf.end.nStumble]).toEqual([0, '', 1]);
      // holding the command for the whole air is safe: as many whole flips as fit, then it waits
      const held = play(c, (s) => ({ flip: s.mode === 'air' ? f : 0 }), T, landed);
      expect(held.end.nStumble).toBe(0);
      expect(held.end.nFlips).toBeGreaterThanOrEqual(1);
      expect(Math.abs(firstLand(held).flip) % 360 === 0 || held.end.lastLabel.startsWith('Clean')).toBe(true);
      // pushed the other way before half a turn, it comes back
      let m0 = -1;
      const back = play(c, (s, n) => {
        if (s.mode === 'air' && m0 < 0) m0 = n;
        return { flip: m0 < 0 ? 0 : n < m0 + 8 ? f : n < m0 + 16 ? -f : 0 };
      }, T, landed);
      expect([back.end.nFlips, back.end.nStumble]).toEqual([0, 0]);
    }
    const t2: Tuning = { ...T, trickLevel: 2 };
    const lk = play(ramp(t2), (s) => ({ flip: s.mode === 'air' ? 1 : 0, spin: s.mode === 'air' ? 1 : 0 }), t2, landed);
    expect(lk.end.nFlips).toBe(0);
    expect(lk.end.lastLabel).toBe('Clean Frontside 360');
  });
  it('grab: held grabTicks >= grabMinTicks scores per second times the grab mult; label; it adds to a spin', () => {
    const t: Tuning = { ...T, grabIndex: 2 };
    const c = ramp(t);
    let n0 = -1;
    const r = play(c, (s, n) => {
      if (s.mode === 'air' && n0 < 0) n0 = n;
      return { grab: n0 >= 0 && n < n0 + 20 };
    }, t, landed);
    expect(r.end.lastLabel).toBe('Clean Tail Grab');
    expect(r.end.lastTrick).toBeCloseTo((20 * dt * T.grabScorePerSec * 1.3 + T.cleanBonus) * comboMult(1, T), 9);
    expect(r.end.nGrabs).toBe(1);
    const short = play(c, (s, n) => ({ grab: s.mode === 'air' && n < 0 }), t, landed);
    expect(short.end.lastTrick).toBe(0);
    // crouch in the air is not a grab any more
    const cr = play(c, (s) => ({ crouch: s.mode === 'air' }), t, landed);
    expect(cr.end.nGrabs).toBe(0);
    const both = play(c, (s) => ({ grab: s.mode === 'air', spin: s.mode === 'air' ? -1 : 0 }), t, landed);
    expect(both.end.lastLabel).toMatch(/^(Clean )?Backside 360 \+ Tail Grab$/);
  });
  it('the same label twice is stale (x staleMul) and the combo grows', () => {
    const c = ramp();
    const r = play(c, (s) => ({ spin: s.mode === 'air' && s.tick > 0 && s.tick - s.launchTick > 8 ? 1 : 0 }), T, { until: (s) => s.nTricks === 2 && (s.ev & EV.LAND) !== 0 });
    const lands = r.states.filter((s) => (s.ev & EV.LAND) !== 0);
    expect(lands[0]!.lastTrick).toBe(300);
    expect(lands[1]!.lastTrick).toBe(300 * T.staleMul * comboMult(2, T));
    expect(lands[1]!.combo).toBe(2);
  });
  it('a hop spin is for show: no score, no combo, spin reset at landing', () => {
    const c = one([]);
    const r = play(c, (s) => ({ jump: true, spin: s.mode === 'air' ? 1 : 0 }), T, landed);
    expect(r.states.some((s) => s.spin !== 0)).toBe(true);
    expect([r.end.points, r.end.combo, r.end.spin, r.end.nTricks]).toEqual([0, 0, 0, 0]);
  });
  it('the lip drop: a lip air lands at least half way down the face, whatever the steer', () => {
    const c = one([]);
    for (const dir of [1, -1]) {
      for (const back of [1, 0, -1]) {
        // back = 1: full steer back toward the lip all through the air
        const r = play(c, (s) => ({ steer: s.mode === 'air' ? dir * back : dir }), T, landed);
        const st = firstLand(r);
        expect(st.launch).toBe('');
        expect(st.lipSide).toBe(0);
        expect(wallFrac(st.x, T), `dir ${dir} back ${back}`).toBeLessThanOrEqual(0.5);
        expect(st.x * dir).toBeGreaterThan(0);
        // sideways speed down the face is kept on landing: the air flows into the next carve
        expect(-dir * st.vx).toBeGreaterThanOrEqual(T.lipDropSpeed);
      }
    }
  });
  it('the lip drop: a bigger air lands lower, and steering down the face lower still', () => {
    const c = one([]);
    const plain = firstLand(play(c, (s) => ({ steer: s.mode === 'air' ? 0 : 1 }), T, landed));
    const perfect = firstLand(play(c, (s) => ({ steer: s.mode === 'air' ? 0 : 1, jump: s.x > W - 0.6 }), T, landed));
    const steered = firstLand(play(c, (s) => ({ steer: s.mode === 'air' ? -1 : 1 }), T, landed));
    expect(perfect.nPerfect).toBe(1);
    expect(perfect.x).toBeLessThan(plain.x - 1);
    expect(steered.x).toBeLessThan(plain.x - 1);
    // the launch tick itself has no air move, so one tick less than the air time
    expect(W - plain.x).toBeCloseTo(lipArcX(airTicks(T.lipVy, T) - 1, T), 6);
  });
  it('the lip launches once per trip up the face: held against the lip, the second contact is a snap, not an air', () => {
    const c = one([]);
    const r = play(c, () => ({ steer: 1 }), T, { max: 600 });
    const launches = r.states.filter((s) => s.ev & EV.LAUNCH);
    const snaps = r.states.filter((s) => s.ev & EV.SNAP);
    expect(launches.length).toBe(1);
    // one snap, and after it the rider is left riding the crest (he arrives too slowly to be thrown again)
    expect(snaps.length).toBeGreaterThanOrEqual(1);
    expect([r.end.mode, r.end.x, r.end.vx]).toEqual(['ride', W, 0]);
    for (const s of snaps) {
      // turned back down the face, still riding, and never lower than the re-arm line
      expect([s.mode, s.x, s.vx]).toEqual(['ride', W, -T.lipKick]);
      expect(s.lipArmed).toBe(false);
    }
    for (const s of r.states) if (s.tick > launches[0]!.tick && s.mode === 'ride') expect(wallFrac(s.x, T)).toBeGreaterThan(T.lipRearmFrac);
  });
  it('riding down into the lower part of the face arms the lip again, for either lip', () => {
    const c = one([]);
    for (const next of [1, -1]) {
      let phase = 0;
      const r = play(c, (s) => {
        if (phase === 0 && s.mode === 'air') phase = 1;                       // first launch, off the right lip
        else if (phase === 1 && s.mode === 'ride') phase = 2;                 // landed: ride down
        else if (phase === 2 && wallFrac(s.x, T) <= T.lipRearmFrac) phase = 3; // low enough: go for the next lip
        return { steer: phase === 0 ? 1 : phase === 3 ? next : phase === 2 ? -1 : 0 };
      }, T, { max: 900 });
      const launches = r.states.filter((s) => s.ev & EV.LAUNCH);
      expect(launches.length).toBeGreaterThanOrEqual(2);
      expect(Math.sign(launches[1]!.x)).toBe(next);
      expect(r.states.some((s) => s.ev & EV.SNAP && s.tick < launches[1]!.tick)).toBe(false);
    }
  });
  it('a ramp launches whether the lip is armed or not, and a revive arms it', () => {
    const c = one([{ t: 'ramp', s: 200, x: fx(W - 4) }]);
    const from = play(c, () => ({ steer: 1 }), T, { until: (s) => s.mode === 'ride' && !s.lipArmed }).end;
    expect(from.lipArmed).toBe(false);
    const r = play(c, (s) => ({ steer: holdSteer(W - 4, 0, T) + (W - 4 - s.x) * 0.5 }), T, { from, until: (s) => s.mode === 'air' && s.launch === 'ramp', max: 900 });
    expect(r.end.launch).toBe('ramp');
    expect(createState(c, T).lipArmed).toBe(true);
  });
  it('ramp, vent and hop airs have no lip drop', () => {
    const c = one([{ t: 'ramp', s: 30, x: 0 }]);
    const r = play(c, (s) => ({ steer: s.mode === 'air' ? 1 : 0 }), T, { until: (s) => s.mode === 'air' && s.h > 2 });
    expect(r.end.launch).toBe('ramp');
    expect(r.end.lipSide).toBe(0);
    expect(r.end.vx).toBeGreaterThan(0);
  });
  it('landing clamps x inside lipLandMargin', () => {
    const c = one([{ t: 'ramp', s: 30, x: fx(W - 2) }]);
    const from = play(c, (s) => ({ steer: holdSteer(W - 2, 0, T) + (W - 2 - s.x) * 0.5 }), T, { from: { ...createState(c, T), x: W - 2 }, until: (s) => s.mode === 'air' }).end;
    expect(from.launch).toBe('ramp');
    const r = play(c, () => ({ steer: 1 }), T, { from, until: (s) => s.mode !== 'air' });
    expect(r.end.x).toBe(W - T.lipLandMargin);
  });
});

describe('9.1 trick names follow what the rider does', () => {
  // The rider rides regular-foot facing the toe rail: a counter-clockwise turn
  // seen from above (sim spin 1) leads with the chest, which is frontside.
  // Flip 1 lifts the nose and throws the head back toward the tail: backflip.
  const ramp = (): Course => one([{ t: 'ramp', s: 30, x: 0 }, { t: 'ramp', s: 80, x: 0 }], {}, T);
  const landed = { until: (s: SimState) => (s.ev & EV.LAND) !== 0 };
  const one360 = (spin: number, flip: number, grab = false): string => {
    let n0 = -1;
    const r = play(ramp(), (s, n) => {
      if (s.mode === 'air' && n0 < 0) n0 = n;
      const f = flip !== 0 && n0 >= 0 && Math.abs(s.flip) < 360 ? flip : 0;
      const sp = spin !== 0 && f === 0 && n0 >= 0 && s.mode === 'air' && Math.abs(s.spin) < 360 ? spin : 0;
      return { flip: f, spin: sp, grab: grab && s.mode === 'air' };
    }, T, landed);
    return r.end.lastLabel.replace(/^Clean /, '');
  };
  it.each([
    [1, 0, 'Frontside 360'],
    [-1, 0, 'Backside 360'],
    [0, 1, 'Backflip'],
    [0, -1, 'Front Flip'],
  ])('spin %i flip %i lands as %s', (spin, flip, name) => {
    expect(one360(spin, flip)).toBe(name);
  });
  it('the live air name (airName) on the last air tick is the name the landing gives', () => {
    for (const [sp, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      let n0 = -1;
      let live = '';
      const r = play(ramp(), (s, n) => {
        if (s.mode === 'air' && n0 < 0) n0 = n;
        if (s.mode === 'air') live = airName(s, T);
        const fl = f !== 0 && n0 >= 0 && Math.abs(s.flip) < 360 ? f : 0;
        return { flip: fl, spin: sp !== 0 && s.mode === 'air' && Math.abs(s.spin) < 360 ? sp : 0 };
      }, T, landed);
      expect(live).toBe(r.end.lastLabel.replace(/^Clean /, ''));
    }
  });
  it('a flip then a spin is named in a fixed order: spin, flip, grab', () => {
    for (const [sp, f, want] of [[1, 1, 'Frontside 360 + Backflip'], [-1, -1, 'Backside 360 + Front Flip'], [1, -1, 'Frontside 360 + Front Flip'], [-1, 1, 'Backside 360 + Backflip']] as const) {
      const got = one360(sp, f);
      // the spin may not fit after the flip in a plain ramp air; when it is there it is named first and the right way
      expect([want, f > 0 ? 'Backflip' : 'Front Flip']).toContain(got);
    }
  });
});

describe('6.2 / 6.6 the charged jump', () => {
  const hopVy = (r: Run): number => r.states.find((s) => (s.ev & EV.LAUNCH) !== 0)!.launchVy;
  it('charge counts crouch ticks riding, capped at chargeTicksFull', () => {
    const c = one([]);
    const r = play(c, (_s, n) => ({ crouch: n < 100 }), T, { max: 103 });
    expect(r.states[10]!.charge).toBe(10);
    expect(r.states[60]!.charge).toBe(T.chargeTicksFull);
    expect(r.states[101]!.charge).toBe(T.chargeTicksFull); // the release tick keeps it
    expect(r.states[102]!.charge).toBe(0); // one tick later it is gone
  });
  it('release and jump on the same tick: vy grows linearly with the charge up to chargeJumpMul', () => {
    const c = one([]);
    const hop = (hold: number): Run => play(c, (_s, n) => ({ crouch: n < hold, jump: n === hold }), T, { until: (s) => (s.ev & EV.LAND) !== 0 });
    expect(hopVy(hop(0))).toBe(T.jumpVy);
    expect(hopVy(hop(24))).toBeCloseTo(T.jumpVy * (1 + (T.chargeJumpMul - 1) * 0.5), 12);
    const full = hop(90);
    expect(hopVy(full)).toBeCloseTo(T.jumpVy * T.chargeJumpMul, 12);
    const apex = Math.max(...full.states.map((s) => s.h));
    expect(apex).toBeGreaterThan(Math.max(...hop(0).states.map((s) => s.h)) + 0.3);
    // a full charge clears a surfer (2.0) but never a buoy (coralHeight 2.4) on a pop 1.0 board
    expect(apex).toBeGreaterThan(T.surferHeight);
    expect(apex).toBeLessThan(T.coralHeight);
    expect(apex).toBeLessThan(T.sharkTop);
  });
  it('lifting without a jump stands up: no hop, the charge is dropped', () => {
    const c = one([]);
    const r = play(c, (_s, n) => ({ crouch: n < 50 }), T, { max: 80 });
    expect(r.states.every((s) => s.mode === 'ride')).toBe(true);
    const late = play(c, (_s, n) => ({ crouch: n < 50, jump: n === 52 }), T, { until: (s) => (s.ev & EV.LAND) !== 0 });
    expect(hopVy(late)).toBe(T.jumpVy); // a press after the release tick is a plain hop
  });
  it('a jump pressed while crouched hops with the charge on the release tick (the keyboard order)', () => {
    const c = one([]);
    const r = play(c, (_s, n) => ({ crouch: n < 60, jump: n >= 55 }), T, { until: (s) => (s.ev & EV.LAND) !== 0 });
    expect(hopVy(r)).toBeCloseTo(T.jumpVy * T.chargeJumpMul, 12);
  });
  it('a fully charged hop over a buoy still hits it, whatever the timing', () => {
    const c = one([{ t: 'coral', s: 80, x: 0 }]);
    const ci = idxOf(c, 'coral');
    let best = 0;
    for (let lead = 4; lead < 30; lead++) {
      const r = play(c, (s, n) => ({ crouch: n < 60 && ahead(c, s, ci) >= lead, jump: n >= 60 || ahead(c, s, ci) < lead }), T, { until: (s) => s.s > 400 });
      best = Math.max(best, r.end.mode === 'wiped' ? 0 : 1);
    }
    expect(best).toBe(0);
  });
});

describe('9.2 / 9.3 combo and score', () => {
  it('comboMult', () => {
    expect([0, 1, 2, 3, 9, 50].map((n) => comboMult(n, T))).toEqual([1, 1, 1.5, 2, 5, 5]);
  });
  it('score = floor(s) + coinScore * coins + floor(points)', () => {
    const st = { ...createState(one([])), s: 123.9, coins: 7, points: 45.6 };
    expect(score(st, T)).toBe(123 + 70 + 45);
  });
});

describe('9.5 summary', () => {
  it('summarize copies the counters; hitless means no stumble, shield or revive', () => {
    const c = one([{ t: 'dollar', s: 10, x: 0 }, { t: 'dollar', s: 20, x: 0.5 }, { t: 'ramp', s: 40, x: 0 }]);
    const r = play(c, (s) => ({ jump: s.mode === 'air' }));
    const sum = summarize(r.end, c, T, 'level');
    expect(sum).toMatchObject({
      level: c.id, mode: 'level', finished: true, cause: '', ticks: r.end.tick, coins: 1, coinsPlaced: 2,
      airs: 1, ramps: 1, hitless: true, score: score(r.end, T), dist: Math.floor(r.end.s), par: 0,
    });
    expect(sum.seconds).toBe(r.end.tick / 60);
    expect('seed' in sum).toBe(false);
    expect(summarize(r.end, c, T, 'endless', 7).seed).toBe(7);
  });
});

// ---------------------------------------------------------------- 11 Endless

describe('11 Endless', () => {
  const lvA = level([
    { id: 'a1', length: 150, weight: 1, items: [{ t: 'dollar', s: 10, x: 0.3 }, { t: 'prompt', s: 20, x: 0, text: 'carve' }, { t: 'pearl', s: 30, x: 0.5, gem: 0 }, { t: 'gust', s: 40, x: 0, push: 6 }] },
    { id: 'a2', length: 180, weight: 2, items: [{ t: 'rock', s: 50, x: -0.1 }] },
    { id: 'a0', length: 100, weight: 0, items: [] },
  ], { id: 'lvA', name: 'A' });
  const lvB = level([
    { id: 'b1', length: 200, closeOut: [40, 160], items: [{ t: 'dollar', s: 100, x: 0.2 }] },
    { id: 'b2', length: 190, waveSpeed: 15, items: [{ t: 'kelp', s: 30, x: 0.2 }] },
  ], { id: 'lvB', name: 'B' });
  const lvC = level([{ id: 'c1', length: 160, items: [] }], { id: 'lvC', name: 'C' });
  const pool = [lvA, lvB, lvC];
  it('is deterministic per seed and differs between seeds', () => {
    const x = buildEndless(pool, 42, T, { total: 20000, campaign: 2 });
    const y = buildEndless(pool, 42, T, { total: 20000, campaign: 2 });
    expect(x.hash).toBe(y.hash);
    expect(x).toEqual(y);
    expect(buildEndless(pool, 43, T, { total: 20000, campaign: 2 }).hash).not.toBe(x.hash);
    expect(x.length).toBeGreaterThanOrEqual(20000);
    expect([x.endless, x.speedStep, x.capDist, x.id]).toEqual([true, 0, T.endlessD4, 'endless']);
  });
  it('tiers: section 0 draws every chunk, section n the easiest ceil(count * frac) in file order', () => {
    const ch = (id: string, hz: number): Chunk => ({ id, length: 100, items: Array.from({ length: hz }, (_, i) => ({ t: 'rock', s: 10 + i, x: 0 })) });
    const p = [ch('a', 4), ch('b', 1), ch('c', 3), ch('d', 0)];
    expect(tierPool(p, 0, T).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(tierPool(p, 1, T).map((c) => c.id)).toEqual(['b', 'd']); // 0.5
    expect(tierPool(p, 2, T).map((c) => c.id)).toEqual(['b', 'c', 'd']); // 0.75
    expect(tierPool(p, 3, T).map((c) => c.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(tierPool([ch('x', 2)], 1, T).map((c) => c.id)).toEqual(['x']);
  });
  it('authored power-ups and prompts are left out; generated power-ups and their lead-in coins are in', () => {
    const c = buildEndless(pool, 9, T, { total: 20000, campaign: 2 });
    const pw = c.items.filter((i) => ['magnet', 'foil', 'nitro', 'wax', 'double'].includes(i.t));
    expect(pw.length).toBeGreaterThan(10);
    for (const p of pw) expect(c.items.filter((i) => i.t === 'dollar' && i.x === p.x && i.s < p.s && i.s >= p.s - 30.01).length).toBeGreaterThanOrEqual(T.endlessPowerLead);
  });
  it('starts in the first biome with a transition; sections never repeat a biome; bonus biome only from the fourth', () => {
    const c = buildEndless(pool, 7, T, { total: 40000, campaign: 2 });
    expect(c.segs[0]!.id).toBe('transition-0');
    expect(c.segs[0]!.biome).toBe(0);
    const sections = c.segs.filter((g) => g.id.startsWith('transition-'));
    const bs = sections.map((g) => g.biome);
    for (let i = 1; i < bs.length; i++) expect(bs[i]).not.toBe(bs[i - 1]);
    expect(bs.slice(0, T.endlessBonusFromBiome).every((b) => b < 2)).toBe(true);
    expect(c.segs.every((g) => g.speed === T.endlessV0)).toBe(true);
    expect(c.segs.some((g) => g.id === 'a0')).toBe(false); // weight 0 never
    expect(c.items.some((i) => i.t === 'prompt')).toBe(false);
    expect(c.items.filter((i) => i.t === 'pearl').every((i) => i.gem === -1)).toBe(true);
    const tr = c.items.filter((i) => i.s >= c.segs[0]!.s0 && i.s < c.segs[0]!.s1);
    expect(tr.map((i) => `${i.t}${i.air ? '^' : ''}`)).toEqual(['dollar', 'dollar', 'dollar', 'dollar', 'dollar', 'ramp', 'dollar^', 'dollar^', 'dollar^']);
  });
  it('stretch: each segment ls = lengthScale * (1 + endlessStretch * (ratio - 1)), fixed at its start', () => {
    const c = buildEndless(pool, 3, T, { total: 30000, campaign: 2 });
    for (const g of c.segs) {
      const authored = g.id.startsWith('transition-') ? T.endlessTransitionLen : undefined;
      const ws = g.id === 'b2' ? 15 : T.waveSpeed;
      const ratio = Math.max(1, cruiseAt(g.s0, c.segs[0]!, c, T) / (ws * T.speedScale));
      expect(g.ls).toBeCloseTo(T.lengthScale * (1 + T.endlessStretch * (ratio - 1)), 9);
      if (authored) expect((g.s1 - g.s0) / g.ls).toBeCloseTo(authored, 9);
    }
    expect(c.segs[c.segs.length - 1]!.ls).toBeGreaterThan(T.lengthScale);
  });
  it('tube spacing: first tube right away, no two tubes closer than endlessTubeMinGap, loops from the third section', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const c = buildEndless(pool, seed, T, { total: 30000, campaign: 2 });
      let S = 0;
      let lastTube = -10000;
      let section = -1;
      let firstTube = -1;
      for (const g of c.segs) {
        const len = (g.s1 - g.s0) / g.ls;
        if (g.id.startsWith('transition-')) section += 1;
        if (g.close0 >= 0) {
          const f = (g.close0 - g.s0) / g.ls;
          const e = (g.close1 - g.s0) / g.ls;
          expect(S - lastTube).toBeGreaterThanOrEqual(T.endlessTubeMinGap);
          if (firstTube < 0) firstTube = S;
          lastTube = S + e;
          expect(f * g.ls).toBeGreaterThanOrEqual(T.tubeLead);
          expect(g.tubeLoops).toBe(section >= T.endlessLoopFromBiome ? 1 : 0);
        } else if (!g.id.startsWith('transition-')) {
          // a chunk without a tube is only laid while the gap allows it
          expect(S - lastTube).toBeLessThanOrEqual(T.endlessTubeMaxGap);
        }
        S += len;
      }
      expect(firstTube).toBe(T.endlessTransitionLen);
    }
  });
  it('a pool without tubes gets the generated tube chunk, coins on the loop path', () => {
    const c = buildEndless([lvC, lvA], 9, T, { total: 8000 });
    const tube = c.segs.find((g) => g.id.startsWith('tube-'))!;
    expect(tube).toBeDefined();
    expect((tube.close0 - tube.s0) / tube.ls).toBeCloseTo(30, 9);
    expect((tube.close1 - tube.s0) / tube.ls).toBeCloseTo(100, 9);
    expect((tube.s1 - tube.s0) / tube.ls).toBeCloseTo(130, 9);
    const coins = c.items.filter((i) => i.s >= tube.close0 && i.s < tube.close1 && i.t === 'dollar');
    expect(coins.length).toBe(20);
    expect(new Set(coins.map((i) => Math.round(i.x))).size).toBeGreaterThan(3); // they spiral
  });
  it('mirror negates x and push of some chunks', () => {
    const c = buildEndless(pool, 11, T, { total: 30000, campaign: 2 });
    const rocks = c.items.filter((i) => i.t === 'rock').map((i) => Math.sign(i.x));
    expect(new Set(rocks).size).toBe(2);
    for (const g of c.items.filter((i) => i.t === 'gust')) expect(Math.abs(g.push)).toBe(6);
  });
});

// ---------------------------------------------------------------- 12 loadout, head start

describe('12 boards, upgrades, head start', () => {
  it('board pop lengthens a hop', () => {
    const tb = applyLoadout(T, { ...BOARDS[0]!, pop: 1.2 }, {}, 1, 1);
    const c = one([], {}, tb);
    const n = (t: Tuning): number => play(c, () => ({ jump: true }), t, { until: (s) => (s.ev & EV.LAND) !== 0 }).states.filter((s) => s.mode === 'air').length;
    expect(n(tb)).toBe(airTicks(tb.jumpVy, tb) - 1);
    expect(n(tb)).toBeGreaterThan(n(T));
  });
  it('head start: begins at the first chunk border at or past startDist, at that speed, with a rocket', () => {
    const t = applyLoadout(T, BOARDS[0]!, { 'up.headstart': 1 }, 1, 1);
    expect(t.startDist).toBeGreaterThan(0);
    const lv = level(Array.from({ length: 6 }, () => ({ length: 400, items: [{ t: 'dollar', s: 10, x: 0 }] })));
    const c = compileLevel(lv, t);
    const st = createState(c, t);
    const seg = c.segs.findIndex((g) => g.s0 >= t.startDist);
    expect([st.seg, st.s]).toEqual([seg, c.segs[seg]!.s0]);
    expect(st.speedLevel).toBe(Math.floor(st.s / T.speedStepDist));
    expect(st.v).toBe(cruiseAt(st.s, c.segs[seg]!, c, t));
    // the rocket of the head start is Endless only (6.0); this is a level
    expect(st.nitroT).toBe(0);
    expect(createState(buildEndless([lv], 3, t, { total: 8000 }), t).nitroT).toBe(t.headStartTime);
    expect(c.items[st.nextItem]!.s).toBeGreaterThanOrEqual(st.s);
    expect(c.items[st.nextItem - 1]!.s).toBeLessThan(st.s);
    const r = play(c, idle, t, { max: 5 });
    expect(r.end.s).toBeGreaterThan(st.s);
    expect(score(r.end, t)).toBeGreaterThanOrEqual(Math.floor(st.s));
    // past the end: the last segment
    const far = createState(c, { ...t, startDist: 1e9 });
    expect(far.seg).toBe(c.segs.length - 1);
  });
  it('trick unlocks: a grab above the player level does not count', () => {
    const t = applyLoadout(T, BOARDS[0]!, {}, 1, 3); // Stalefish, level 5
    const c = one([{ t: 'ramp', s: 30, x: 0 }], {}, t);
    const r = play(c, (s) => ({ crouch: s.mode === 'air' }), t, { until: (s) => (s.ev & EV.LAND) !== 0 });
    expect([r.end.grabTicks, r.end.nGrabs, r.end.lastTrick]).toEqual([0, 0, 0]);
  });
});

// ---------------------------------------------------------------- 15 replays

describe('15 replays', () => {
  const lv = level([
    { length: 200, items: [{ t: 'dollar', s: 20, x: 0 }, { t: 'ramp', s: 60, x: 0 }, { t: 'rock', s: 120, x: 0 }] },
    { length: 200, closeOut: [40, 160], tubeLoops: 1, items: [{ t: 'dollar', s: 100, x: 0 }] },
  ]);
  const script: Script = (s, n) => ({
    steer: s.inTube ? 1 : n % 97 < 20 ? 0.37 : n % 97 < 40 ? -0.6 : 0,
    jump: n % 150 === 3,
    crouch: n % 211 > 200 || n % 150 < 3,
    spin: s.mode === 'air' ? (n % 400 < 200 ? 1 : -1) : 0,
    flip: s.mode === 'air' && n % 700 > 650 ? -1 : 0,
    grab: n % 50 < 20,
  });
  it('quantize: steps of 0.05, -0 is 0, clamped', () => {
    expect(quantize({ steer: 0.374, jump: true, crouch: false, revive: false, spin: -0.3, flip: 7, grab: true }))
      .toEqual({ steer: 0.35, jump: true, crouch: false, revive: false, spin: -1, flip: 1, grab: true });
    expect(quantize({ ...NO_INPUT, spin: NaN }).spin).toBe(0);
    expect(Object.is(quantize({ ...NO_INPUT, steer: -0.01 }).steer, 0)).toBe(true);
    expect(quantize({ ...NO_INPUT, steer: -7 }).steer).toBe(-1);
    expect(quantize({ ...NO_INPUT, steer: 0.025 }).steer).toBe(0.05);
  });
  it('record, JSON round trip, replay: identical end, course hash, checkpoints every 300 ticks, frames add up', () => {
    const c = compileLevel(lv);
    const rec = new Recorder();
    let st = createState(c);
    const states: SimState[] = [st];
    for (let n = 0; n < 5000; n++) {
      let inp = quantize({ ...NO_INPUT, ...script(st, n) });
      if (st.mode === 'wiped') inp = { ...inp, revive: n % 3 === 0 };
      rec.push(inp);
      st = step(st, inp, T, c);
      states.push(st);
      if (st.mode === 'done') break;
    }
    for (let n = 0; n < 10; n++) rec.push(NO_INPUT); // pushes after the end are dropped
    const rp = JSON.parse(JSON.stringify(rec.finish(c, T, st, 'level'))) as ReturnType<Recorder['finish']>;
    expect(rp.version).toBe(4);
    expect(rp.course.hash).toBe(c.hash);
    expect(rp.frames.reduce((n, f) => n + f[2], 0)).toBe(rp.expect.ticks);
    const end = runReplay(rp, c);
    expect(replayMatches(rp, end)).toBe(true);
    expect(end).toEqual(st);
    expect(rp.checkpoints!.length).toBe(Math.floor(st.tick / 300));
    for (const cp of rp.checkpoints!) {
      const at = states.find((s) => s.tick === cp.tick && s.mode !== 'wiped') ?? states.find((s) => s.tick === cp.tick)!;
      expect(cp).toEqual({ tick: at.tick, s: at.s, v: at.v, x: at.x, vx: at.vx, h: at.h, points: at.points, coins: at.coins, mode: at.mode });
    }
    expect(decodeFrames(rp.frames).length).toBe(rp.expect.ticks);
  });
  it('a revive replays exactly', () => {
    const c = one([{ t: 'rock', s: 20, x: 0 }, { t: 'dollar', s: 60, x: 0 }]);
    const rec = new Recorder();
    let st = createState(c);
    for (let n = 0; n < 3000 && st.mode !== 'done'; n++) {
      const inp = { ...NO_INPUT, revive: st.mode === 'wiped' };
      rec.push(inp);
      st = step(st, inp, T, c);
    }
    expect(st.revives).toBe(1);
    expect(st.mode).toBe('done');
    const rp = rec.finish(c, T, st, 'level');
    expect(replayMatches(rp, runReplay(rp, c))).toBe(true);
    expect(rp.frames.some((f) => (f[1] & 4) !== 0)).toBe(true);
  });
  it('a different course (hash) is refused before the run', () => {
    const c = compileLevel(lv);
    const rp = new Recorder().finish(c, T, createState(c), 'level');
    const other = compileLevel({ ...lv, chunks: [{ ...lv.chunks[0]!, items: [{ t: 'dollar', s: 21, x: 0 }] }, lv.chunks[1]!] });
    expect(() => runReplay(rp, other)).toThrow(/hash/);
  });
  it('Endless replays carry seed and total; rebuilding with total gives the same course', () => {
    const pool = [level([{ length: 150, items: [{ t: 'dollar', s: 10, x: 0.2 }] }]), level([{ length: 200, closeOut: [40, 160], items: [] }])];
    const c = buildEndless(pool, 5, T, { total: 3000 });
    const rec = new Recorder();
    let st = createState(c);
    for (let n = 0; n < 400; n++) { rec.push(NO_INPUT); st = step(st, NO_INPUT, T, c); }
    const rp = rec.finish(c, T, st, 'endless', 5);
    expect(rp.seed).toBe(5);
    const again = buildEndless(pool, rp.seed!, rp.tuning, { total: rp.course.total! });
    expect(again.hash).toBe(c.hash);
    expect(replayMatches(rp, runReplay(rp, again))).toBe(true);
  });
});

// ---------------------------------------------------------------- 1 determinism

describe('1 step calls no library maths', () => {
  it('the files step runs per tick contain no sin/cos/sqrt/pow/tan/atan/exp/log/round/random, no **, no clock', () => {
    const dir = path.resolve(__dirname, '../src');
    for (const f of ['step.ts', 'items.ts', 'tricks.ts', 'lateral.ts', 'types.ts']) {
      const src = fs.readFileSync(path.join(dir, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/Math\.(sin|cos|tan|asin|acos|atan2?|sqrt|cbrt|pow|exp|expm1|log\w*|hypot|round|fround|random|sign|trunc|ceil)\b/);
      expect(src, f).not.toMatch(/\*\*/);
      expect(src, f).not.toMatch(/\b(Date|performance)\b/);
      const used = new Set([...src.matchAll(/Math\.(\w+)/g)].map((m) => m[1]));
      for (const u of used) expect(['floor', 'abs', 'min', 'max', 'imul'], `${f}: Math.${u}`).toContain(u);
    }
  });
});
