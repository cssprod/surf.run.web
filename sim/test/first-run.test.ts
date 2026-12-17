// The first 30 seconds (owner, on a phone: "the barrel comes way too early,
// the jump comes way too early, and you jump way too high"). Measured with
// the clean planner bot, which takes every ramp and lip it can: an Endless run
// has no ramp and no tube in its first 20 s, and its first tube comes after
// half a minute; no air in the first 30 s of the first level goes above 2.5 m.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, EV, buildEndless, compileLevel } from '../src/index';
import { ALL_LEVELS, CAMPAIGN } from '../../levels/index';
import { cleanBot, runBot } from '../../tools/bots';

const T = DEFAULT_TUNING;
const sec = (tick: number): number => tick / T.tickHz;

describe('the first 30 seconds', () => {
  it.each([1, 2, 3])('Endless seed %i: no ramp or tube in the first 20 s, the first tube after 30 s', (seed) => {
    const c = buildEndless(ALL_LEVELS, seed, T);
    let ramp = -1, tube = -1;
    runBot(c, T, cleanBot(c, T), {
      maxTicks: 90 * T.tickHz,
      onStep: (st) => {
        if ((st.ev & EV.LAUNCH) && (st.launch === 'ramp' || st.launch === 'vent') && ramp < 0) ramp = sec(st.tick);
        if ((st.ev & EV.TUBE_WARN) && tube < 0) tube = sec(st.tick);
      },
    });
    expect(ramp < 0 || ramp >= 20, `first ramp at ${ramp} s`).toBe(true);
    expect(tube, 'first tube warning').toBeGreaterThanOrEqual(30);
  });

  it('Sunset Cove: no air above 2.5 m in the first 30 s', () => {
    const c = compileLevel(CAMPAIGN[0]!, T);
    let peak = 0;
    runBot(c, T, cleanBot(c, T), { maxTicks: 30 * T.tickHz, onStep: (st) => { if (st.mode === 'air') peak = Math.max(peak, st.h); } });
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(2.5);
  });
});
