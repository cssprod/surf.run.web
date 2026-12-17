// The drawn state between ticks (web/src/app/interp.ts): a numeric judder
// probe. Frames at 60, 90 and 120 Hz and at uneven phone frame times are fed
// to the same fixed 60 Hz loop as run.ts; the drawn rider speed (drawn metres
// per frame / frame time) must stay close to the sim's speed. Without the
// interpolation a 120 Hz screen draws 0 then 2 ticks of motion: a 100% speed
// error every frame.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, compileLevel, createState, halfWidth, quantize, step, type SimState } from '@sim';
import { CAMPAIGN } from '../../levels/index';
import { planBot } from '../../tools/bots';
import { lerpState } from '../src/app/interp';

const t = DEFAULT_TUNING;
const W = halfWidth(t);

/** Worst relative error of the drawn speed over 4 s of frames (frame times from `ft`). */
function judder(ft: (i: number) => number, interp: boolean): number {
  const c = compileLevel(CAMPAIGN[0]!, t);
  const bot = planBot(c, t);
  let st = createState(c, t), prev = st;
  const view = { ...st } as SimState;
  const dt = 1 / t.tickHz;
  let acc = 0, lastS = -1, worst = 0;
  for (let i = 0; i < 400; i++) {
    const f = ft(i);
    acc += f;
    while (acc >= dt) { acc -= dt; prev = st; st = step(st, quantize(bot(st)), t, c); }
    const d = interp ? lerpState(prev, st, acc / dt, W, view) : st;
    if (lastS >= 0 && i > 20) worst = Math.max(worst, Math.abs((d.s - lastS) / f - st.v) / st.v);
    lastS = d.s;
  }
  return worst;
}

describe('lerpState', () => {
  // a phone: mostly 60 Hz with late and early frames (rAF jitter)
  const jitter = (i: number): number => (i % 7 === 3 ? 0.022 : i % 7 === 4 ? 0.0113 : 1 / 60);
  for (const [name, ft] of [['60 Hz', () => 1 / 60], ['90 Hz', () => 1 / 90], ['120 Hz', () => 1 / 120], ['jittery 60 Hz', jitter]] as const) {
    it(`draws a steady speed at ${name}`, () => {
      const raw = judder(ft, false), smooth = judder(ft, true);
      // the probe numbers, for the report
      console.log(`judder ${name}: raw ${(raw * 100).toFixed(0)}%, interpolated ${(smooth * 100).toFixed(1)}%`);
      expect(smooth).toBeLessThan(0.06);
    });
  }

  it('blends x the short way across the tube seam and never across a wipeout', () => {
    const c = compileLevel(CAMPAIGN[0]!, t);
    const a = createState(c, t);
    const prev = { ...a, tick: 10, x: W - 0.2, mode: 'ride' as const };
    const cur = { ...a, tick: 11, x: -W + 0.2, mode: 'ride' as const };
    const out = lerpState(prev, cur, 0.5, W, { ...a });
    expect(Math.abs(Math.abs(out.x) - W)).toBeLessThan(1e-9);
    const wiped = lerpState({ ...prev, s: 0 }, { ...cur, s: 10, mode: 'wiped' as const }, 0.5, W, { ...a });
    expect(wiped.s).toBe(10);
    // not consecutive (a warp): the newest tick as is
    expect(lerpState({ ...prev, tick: 3, s: 0 }, { ...cur, s: 10 }, 0.5, W, { ...a }).s).toBe(10);
  });

  it('keeps the newest tick for everything but the blended numbers', () => {
    const c = compileLevel(CAMPAIGN[0]!, t);
    const a = createState(c, t);
    const out = lerpState({ ...a, tick: 4, ev: 1, points: 5 }, { ...a, tick: 5, ev: 2, points: 9 }, 0.3, W, { ...a });
    expect([out.tick, out.ev, out.points]).toEqual([5, 2, 9]);
  });
});
