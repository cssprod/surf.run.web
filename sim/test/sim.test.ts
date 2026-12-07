import { describe, expect, it } from 'vitest';
import cove from '../../levels/sunset-cove.json';
import coral from '../../levels/coral-shallows.json';
import {
  DEFAULT_TUNING as T, NO_INPUT, Recorder, compileLevel, createState, quantize,
  replayMatches, runReplay, step, type Course, type Input, type Item, type SimState,
} from '../src/index';

const course = (items: Item[], extra: object = {}, length = 2000): Course =>
  compileLevel({ id: 't', name: 't', sky: '', water: '', chunks: [{ id: 'c', length, items, ...extra }] });
const OPEN = course([]);

type Bot = (st: SimState) => Input;
function run(bot: Bot, ticks: number, c: Course = OPEN) {
  let st = createState(c);
  const rec = new Recorder();
  let launches = 0;
  let hits = 0;
  for (let i = 0; i < ticks && st.mode !== 'wiped' && st.mode !== 'done'; i++) {
    const inp = quantize(bot(st));
    rec.push(inp);
    st = step(st, inp, T, c);
    if (st.event === 'launch') launches++;
    hits += st.hits.length;
  }
  return { st, rec, launches, hits };
}
const pumper = (): Bot => {
  let up = true;
  return (st) => {
    if (st.theta > 100) up = false;
    if (st.theta < 10) up = true;
    return { ...NO_INPUT, carve: up ? 1 : -1 };
  };
};
const hold = (th: number): Bot => (st) => ({ ...NO_INPUT, carve: st.theta < th ? 1 : 0.2 });
/** pump for speed, then go for the lip and do `air` while airborne */
const jumper = (air: (st: SimState) => Partial<Input>): Bot => {
  const pump = pumper();
  let t = 0;
  return (st) => {
    t++;
    if (st.mode === 'air') return { ...NO_INPUT, ...air(st) };
    return t < 300 ? pump(st) : { ...NO_INPUT, carve: 1 };
  };
};
/** follows coins, steers around hazards; no tricks */
function linerBot(c: Course): Bot {
  return (st) => {
    let target = 60;
    let coinS = Infinity;
    for (let i = st.nextItem; i < c.items.length; i++) {
      const it = c.items[i]!;
      if (it.s - st.s > 22) break;
      if (it.air) continue;
      if ((it.t === 'dollar' || it.t === 'pearl') && it.s < coinS && it.th < 140) { coinS = it.s; target = it.th; }
    }
    for (let i = st.nextItem; i < c.items.length; i++) {
      const it = c.items[i]!;
      if (it.s - st.s > 16) break;
      if (['rock', 'coral', 'kelp'].includes(it.t) && Math.abs(it.th - target) < 22) target = it.th + 34;
    }
    const d = target - st.theta;
    return { ...NO_INPUT, carve: d > 3 ? 1 : d < -6 ? -1 : 0.25 };
  };
}

describe('movement', () => {
  it('idling in the trough gets caught by the foam ball', () => {
    const { st } = run(() => NO_INPUT, 60 * 60);
    expect(st.cause).toBe('foam');
    expect(st.tick).toBeGreaterThan(60 * 8);
  });
  it('pumping outruns the foam ball', () => {
    const { st } = run(pumper(), 60 * 60);
    expect(st.mode).toBe('ride');
    expect(st.gap).toBeGreaterThan(T.startGap);
  });
  it('stall slows to the floor', () => {
    const { st } = run(() => ({ ...NO_INPUT, stall: true }), 100);
    expect(st.v).toBeCloseTo(T.waveSpeed + T.stallFloorOffset);
  });
});

describe('tricks', () => {
  it('a clean 360 with a grab scores and starts a combo', () => {
    const { st, launches } = run(jumper((s) => ({ spin: Math.abs(s.spin) < 355 ? 1 : 0, grab: 2 })), 60 * 9);
    expect(launches).toBeGreaterThan(0);
    expect(st.cause).toBe('');
    expect(st.bestCombo).toBeGreaterThan(0);
    expect(st.lastLabel).toContain('360 Spin');
    expect(st.lastLabel).toContain('Tail Grab');
  });
  it('a backflip lands and a half spin wipes out', () => {
    const flip = run(jumper((s) => ({ carve: s.flip < 350 ? -1 : 0 })), 60 * 9).st;
    expect(flip.cause).toBe('');
    expect(flip.lastLabel).toContain('Backflip');
    expect(run(jumper((s) => ({ spin: Math.abs(s.spin) < 170 ? 1 : 0 })), 60 * 9).st.cause).toBe('landing');
  });
  it('chained tricks raise the multiplier, and the chain times out', () => {
    const { st } = run(jumper((s) => ({ spin: Math.abs(s.spin) < 355 ? 1 : 0 })), 60 * 14);
    expect(st.bestCombo).toBeGreaterThan(1);
    let later = st;
    for (let i = 0; i < 60 * 12 && later.mode !== 'wiped'; i++) later = step(later, NO_INPUT, T, OPEN);
    expect(later.combo).toBe(0);
  });
});

describe('items', () => {
  it('collects coins on its line and misses coins off it', () => {
    const c = course([{ t: 'dollar', s: 20, th: 0 }, { t: 'pearl', s: 30, th: 0 }, { t: 'dollar', s: 40, th: 90 }]);
    const { st } = run(() => NO_INPUT, 300, c);
    expect(st.coins).toBe(1 + T.pearlValue);
  });
  it('magnet collects coins anywhere', () => {
    const c = course([{ t: 'magnet', s: 10, th: 0 }, { t: 'dollar', s: 40, th: 120 }, { t: 'dollar', s: 50, th: 150, air: true }]);
    expect(run(() => NO_INPUT, 300, c).st.coins).toBe(2);
  });
  it('rock and coral wipe out head-on, not when carved around', () => {
    const c = course([{ t: 'coral', s: 30, th: 0 }]);
    expect(run(() => NO_INPUT, 600, c).st.cause).toBe('coral');
    const dodge = run(hold(50), 300, c).st;
    expect(dodge.cause).toBe('');
    expect(dodge.s).toBeGreaterThan(30);
  });
  it('foil rides over rocks and kelp', () => {
    const c = course([{ t: 'foil', s: 10, th: 0 }, { t: 'rock', s: 30, th: 0 }, { t: 'kelp', s: 40, th: 0 }]);
    const { st, hits } = run(() => NO_INPUT, 240, c);
    expect(st.cause).toBe('');
    expect(hits).toBe(1);
  });
  it('kelp slows the surfer', () => {
    const c = course([{ t: 'kelp', s: 20, th: 0 }]);
    const a = run(() => NO_INPUT, 120, c).st;
    const b = run(() => NO_INPUT, 120).st;
    expect(a.s).toBeLessThan(b.s);
  });
  it('jellyfish stuns only in the air', () => {
    const c = course(Array.from({ length: 80 }, (_, i) => ({ t: 'jelly', s: 20 + i * 2, th: 150, air: true })));
    expect(run(() => NO_INPUT, 200, c).hits).toBe(0);
    let stunned = false;
    let st = createState(c);
    const bot = jumper(() => ({}));
    for (let i = 0; i < 60 * 9 && st.mode !== 'wiped'; i++) {
      st = step(st, quantize(bot(st)), T, c);
      if (st.stunT > 0) stunned = true;
    }
    expect(stunned).toBe(true);
  });
  it('a close-out speeds the foam up and nitro beats it', () => {
    const closed = course([], { closeOut: [0, 400] });
    const plain = run(hold(60), 60 * 6).st;
    const shut = run(hold(60), 60 * 6, closed).st;
    expect(shut.gap).toBeLessThan(plain.gap);
    const boosted = run(hold(60), 60 * 2, course([{ t: 'nitro', s: 1, th: 0 }], { closeOut: [0, 400] })).st;
    expect(boosted.gap).toBeGreaterThan(run(hold(60), 60 * 2, closed).st.gap);
  });
});

describe('levels', () => {
  for (const data of [cove, coral]) {
    const c = compileLevel(data);
    it(`${data.name} can be finished by a no-tricks bot`, () => {
      const { st } = run(linerBot(c), 60 * 240, c);
      expect(st.cause).toBe('');
      expect(st.mode).toBe('done');
      expect(st.coins).toBeGreaterThan(20);
    });
    it(`${data.name} replays to the identical result`, () => {
      const { st, rec } = run(linerBot(c), 60 * 240, c);
      const replay = JSON.parse(JSON.stringify(rec.finish(c, T, st)));
      expect(replayMatches(replay, runReplay(replay, c))).toBe(true);
    });
    it(`${data.name} punishes idling`, () => {
      expect(run(() => NO_INPUT, 60 * 240, c).st.mode).toBe('wiped');
    });
  }
});
