import { describe, expect, it } from 'vitest';
import greybox from '../../levels/greybox.json';
import {
  DEFAULT_TUNING as T, EMPTY_LEVEL, NO_INPUT, Recorder, createState, quantize,
  replayMatches, runReplay, step, type Input, type Level, type SimState,
} from '../src/index';

type Bot = (st: SimState) => Input;
function run(bot: Bot, ticks: number, level: Level = EMPTY_LEVEL) {
  let st = createState();
  const rec = new Recorder();
  let launches = 0;
  for (let i = 0; i < ticks && st.mode !== 'wiped'; i++) {
    const inp = quantize(bot(st));
    rec.push(inp);
    st = step(st, inp, T, level);
    if (st.event === 'launch') launches++;
  }
  return { st, rec, launches };
}
let up = true;
const pump: Bot = (st) => {
  if (st.theta > 100) up = false;
  if (st.theta < 10) up = true;
  return { ...NO_INPUT, carve: up ? 1 : -1 };
};

describe('sim', () => {
  it('idling in the trough gets caught by the foam ball', () => {
    const { st } = run(() => NO_INPUT, 60 * 60);
    expect(st.cause).toBe('foam');
    expect(st.tick).toBeGreaterThan(60 * 8);
  });

  it('pumping outruns the foam ball', () => {
    const { st } = run(pump, 60 * 60);
    expect(st.mode).toBe('ride');
    expect(st.gap).toBeGreaterThan(T.startGap);
  });

  it('climbing costs speed and dropping returns it', () => {
    let st = createState();
    const v0 = st.v;
    for (let i = 0; i < 30; i++) st = step(st, { ...NO_INPUT, carve: 1 }, T);
    expect(st.v).toBeLessThan(v0);
    const vTop = st.v;
    for (let i = 0; i < 30; i++) st = step(st, { ...NO_INPUT, carve: -1 }, T);
    expect(st.v).toBeGreaterThan(vTop);
  });

  it('stall slows to the floor', () => {
    const { st } = run(() => ({ ...NO_INPUT, stall: true }), 120);
    expect(st.v).toBeCloseTo(T.stallFloor);
  });

  it('launches off the lip with speed and lands a clean 360 with a grab', () => {
    // pump for speed, then hold carve up to the lip
    let t = 0;
    const { st, launches } = run((s) => {
      t++;
      if (s.mode === 'air') return { ...NO_INPUT, spin: Math.abs(s.spin) < 360 ? 1 : 0, grab: true };
      return t < 400 ? pump(s) : { ...NO_INPUT, carve: 1 };
    }, 60 * 30);
    expect(launches).toBeGreaterThan(0);
    expect(st.cause).not.toBe('landing');
    expect(st.points).toBeGreaterThan(T.spinScore);
  });

  it('landing sideways is a wipeout', () => {
    let t = 0;
    const { st } = run((s) => {
      t++;
      if (s.mode === 'air') return { ...NO_INPUT, spin: Math.abs(s.spin) < 170 ? 1 : 0 };
      return t < 400 ? pump(s) : { ...NO_INPUT, carve: 1 };
    }, 60 * 30);
    expect(st.cause).toBe('landing');
  });

  it('hitting a rock head-on is a wipeout, and carving around it is not', () => {
    const level: Level = { id: 't', loopLength: 1000, rocks: [{ s: 30, theta: 0 }] };
    expect(run(() => NO_INPUT, 600, level).st.cause).toBe('rock');
    const dodge = run((s) => ({ ...NO_INPUT, carve: s.theta < 40 ? 1 : 0.3 }), 300, level).st;
    expect(dodge.cause).toBe('');
    expect(dodge.s).toBeGreaterThan(30);
  });

  it('a recorded run replays to the identical result', () => {
    const { st, rec } = run(pump, 60 * 120, greybox);
    const replay = JSON.parse(JSON.stringify(rec.finish(greybox, T, st)));
    expect(replayMatches(replay, runReplay(replay, greybox))).toBe(true);
  });
});
