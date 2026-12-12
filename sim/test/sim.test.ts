import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { hold, jumper, linerBot, pumper, type Bot } from '../../tools/bots';
import {
  BOARDS, DEFAULT_TUNING as T, NO_INPUT, Recorder, applyBoard, buildEndless, compileLevel, createState,
  itemTheta, playerLevel, quantize, replayMatches, revive, runReplay, step, xpForLevel,
  type Course, type Item, type Tuning,
} from '../src/index';

const course = (items: Item[], extra: object = {}, length = 2000): Course =>
  compileLevel({ id: 't', name: 't', sky: '', water: '', chunks: [{ id: 'c', length, items, ...extra }] });
const OPEN = course([]);

function run(bot: Bot, ticks: number, c: Course = OPEN, t: Tuning = T) {
  let st = createState(c, t);
  const rec = new Recorder();
  let launches = 0;
  let hits = 0;
  for (let i = 0; i < ticks && st.mode !== 'wiped' && st.mode !== 'done'; i++) {
    const inp = quantize(bot(st));
    rec.push(inp);
    st = step(st, inp, t, c);
    if (st.event === 'launch') launches++;
    hits += st.hits.length;
  }
  return { st, rec, launches, hits };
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

describe('biome rules', () => {
  it('a gust pushes theta for its length, then stops', () => {
    const c = course([{ t: 'gust', s: 5, th: 0, push: 80, len: 30 }]);
    let st = createState(c);
    let peak = 0;
    for (let i = 0; i < 400; i++) { st = step(st, NO_INPUT, T, c); peak = Math.max(peak, st.theta); }
    expect(peak).toBeGreaterThan(40);
    expect(st.theta).toBe(0);
  });
  it('an iceberg shockwave shoves the surfer up the wall', () => {
    const c = course([{ t: 'berg', s: 5, th: 0, push: 140, len: 4 }]);
    let st = createState(c);
    let peak = 0;
    for (let i = 0; i < 90; i++) { st = step(st, NO_INPUT, T, c); peak = Math.max(peak, st.theta); }
    expect(peak).toBeGreaterThan(20);
    expect(peak).toBeLessThan(70);
  });
  it('lightning boosts only a surfer riding high', () => {
    const c = course([{ t: 'bolt', s: 60, th: 0 }]);
    expect(run(hold(110), 60 * 6, c).st.s).toBeGreaterThan(run(hold(110), 60 * 6).st.s + 3);
    expect(run(hold(40), 60 * 6, c).st.s).toBe(run(hold(40), 60 * 6).st.s);
  });
  it('a steam vent launches the surfer and lands them where they left', () => {
    const c = course([{ t: 'vent', s: 20, th: 0 }]);
    const { st, launches } = run(() => NO_INPUT, 240, c);
    expect(launches).toBe(1);
    expect(st.mode).toBe('ride');
    expect(st.theta).toBeLessThan(5);
  });
  it('drifting ice and crossing jet skis hit at their current angle only', () => {
    let hitCount = 0;
    for (let th0 = 0; th0 < 150; th0 += 5) {
      const ice: Item = { t: 'ice', s: 30, th: th0 };
      const c = course([ice]);
      let st = createState(c);
      while (st.nextItem === 0) st = step(st, NO_INPUT, T, c);
      const at = itemTheta(ice, st.tick, T);
      expect(at).not.toBe(th0);
      expect(st.cause === 'ice').toBe(Math.abs(st.theta - at) <= T.iceHalfWidthDeg);
      if (st.cause === 'ice') hitCount++;
    }
    expect(hitCount).toBeGreaterThan(1);
    expect(hitCount).toBeLessThan(8);
    const jet: Item = { t: 'jetski', s: 400, th: 70 };
    const seen = new Set<number>();
    for (let k = 0; k < 400; k += 20) seen.add(Math.round(itemTheta(jet, k, T) / 10));
    expect(seen.size).toBeGreaterThan(4);
  });
});

describe('revive', () => {
  const rocks = course([{ t: 'rock', s: 30, th: 0 }, { t: 'rock', s: 40, th: 0 }, { t: 'rock', s: 400, th: 0 }], {}, 600);
  it('only a wiped-out run can be revived', () => {
    const st = createState(rocks, T);
    expect(revive(st, T, rocks)).toBe(st);
  });
  it('puts the surfer back on the face with lead and a grace period, same tick', () => {
    const wiped = run(() => NO_INPUT, 600, rocks).st;
    expect(wiped.cause).toBe('rock');
    const r = revive(wiped, T, rocks);
    expect(r).toMatchObject({ mode: 'ride', cause: '', event: 'revive', tick: wiped.tick, theta: 0, revives: 1, combo: 0 });
    expect(r.gap).toBeGreaterThanOrEqual(T.reviveGap);
    expect(r.graceT).toBe(T.reviveGraceSec);
  });
  it('grace passes through hazards, then expires so the next one wipes out', () => {
    let st = revive(run(() => NO_INPUT, 600, rocks).st, T, rocks);
    let passedSecond = false;
    while (st.mode === 'ride' && st.tick < 60 * 120) {
      st = step(st, NO_INPUT, T, rocks);
      if (st.s > 40 && st.mode === 'ride') passedSecond = true;
    }
    expect(passedSecond).toBe(true);
    expect(st.graceT).toBe(0);
    expect(st.mode).toBe('wiped');
  });
  it('grace holds off the foam ball', () => {
    let st = { ...createState(OPEN, T), gap: 0.01, graceT: 1 };
    st = step(st, NO_INPUT, T, OPEN);
    expect(st.mode).toBe('ride');
  });
  it('a run with a continue replays exactly', () => {
    let st = createState(rocks, T);
    const rec = new Recorder();
    while (st.mode !== 'done' && st.tick < 60 * 60) {
      if (st.mode === 'wiped') {
        if (st.revives >= T.revivesPerRun) break;
        rec.revive(st.tick);
        st = revive(st, T, rocks);
      }
      const inp = quantize(st.revives > 0 ? hold(50)(st) : NO_INPUT);
      rec.push(inp);
      st = step(st, inp, T, rocks);
    }
    expect(st.revives).toBe(1);
    expect(st.mode).toBe('done');
    const replay = JSON.parse(JSON.stringify(rec.finish(rocks, T, st)));
    expect(replay.revives).toEqual([rec.revives[0]]);
    expect(replayMatches(replay, runReplay(replay, rocks))).toBe(true);
  });
});

describe('progression', () => {
  it('boards change the tuning they claim to', () => {
    const [long, short, fish] = BOARDS.map((b) => applyBoard(T, b));
    expect(short!.turnRateDeg).toBeGreaterThan(long!.turnRateDeg);
    expect(long!.landToleranceDeg).toBeGreaterThan(short!.landToleranceDeg);
    // the fish holds more speed idling in the trough
    expect(run(() => NO_INPUT, 300, OPEN, fish).st.s).toBeGreaterThan(run(() => NO_INPUT, 300, OPEN, long).st.s);
  });
  it('locked tricks do nothing', () => {
    const locked = { ...T, trickLevel: 1 };
    const flip = run(jumper(() => ({ carve: -1, grab: 3 })), 60 * 9, OPEN, locked).st;
    expect(flip.cause).toBe('');
    expect(flip.bestCombo).toBe(0);
  });
  it('player level follows lifetime score', () => {
    expect(playerLevel(0)).toBe(1);
    expect(playerLevel(xpForLevel(3))).toBe(3);
    expect(playerLevel(xpForLevel(3) - 1)).toBe(2);
  });
});

describe('endless', () => {
  it('the same seed builds the same course, different seeds differ', () => {
    const a = buildEndless(ALL_LEVELS, 7);
    expect(buildEndless(ALL_LEVELS, 7)).toEqual(a);
    expect(buildEndless(ALL_LEVELS, 8).segs.map((s) => s.id)).not.toEqual(a.segs.map((s) => s.id));
    expect(a.length).toBeGreaterThanOrEqual(30000);
    expect(a.items.some((it) => it.t === 'prompt')).toBe(false);
  });
  it('switches biome about every 1000 m and speeds up', () => {
    const c = buildEndless(ALL_LEVELS, 3);
    const starts = c.segs.filter((s) => s.id.startsWith('transition'));
    expect(starts.length).toBeGreaterThan(20);
    expect(starts[1]!.s0 - starts[0]!.s0).toBeGreaterThan(1000);
    expect(starts[1]!.s0 - starts[0]!.s0).toBeLessThan(1400);
    expect(starts[1]!.biome).not.toBe(starts[0]!.biome);
  });
  it('a bot survives the first 2 km and the run replays exactly', () => {
    const c = buildEndless(ALL_LEVELS, 11);
    const { st, rec } = run(linerBot(c), 60 * 150, c);
    expect(st.cause).toBe('');
    expect(st.s).toBeGreaterThan(1800);
    const replay = JSON.parse(JSON.stringify(rec.finish(c, T, st, 11)));
    expect(replayMatches(replay, runReplay(replay, buildEndless(ALL_LEVELS, replay.seed)))).toBe(true);
  });
});

describe('levels', () => {
  for (const data of ALL_LEVELS) {
    const c = compileLevel(data);
    it(`${data.name} can be finished by a no-tricks bot`, () => {
      const { st } = run(linerBot(c), 60 * 240, c);
      expect(`${st.cause} at ${Math.round(st.s)} m, theta ${Math.round(st.theta)}`).toBe(` at ${c.length} m, theta ${Math.round(st.theta)}`);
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
