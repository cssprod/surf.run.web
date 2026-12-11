// The too-late hint (prompts.ts spinRefused): a spin asked for early in a lip
// air turns; asked for once a whole turn no longer fits, the sim refuses it and
// the hint's check says so. Driven through the real sim.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { DEFAULT_TUNING, compileLevel, createState, step, type Input, type SimState } from '../../sim/src/index';
import { spinRefused } from '../src/app/prompts';

const t = { ...DEFAULT_TUNING, trickLevel: 99 };
const c = compileLevel(ALL_LEVELS[0]!, t);
const none: Input = { steer: 0, jump: false, crouch: false, spin: 0, flip: 0, grab: false, revive: false };

/** Steer to the right lip and stop on the launch tick. */
function toLip(): SimState {
  let st = createState(c, t);
  while (st.tick < 3000 && !(st.mode === 'air' && st.launch === 'lip')) st = step(st, { ...none, steer: 1 }, t, c);
  expect(st.launch).toBe('lip');
  return st;
}

/** Ticks after the launch the spin is first asked for -> refused on that tick, and the turns done by the landing. */
function tryAt(wait: number): { refused: boolean; spin: number } {
  let st = toLip();
  for (let k = 0; k < wait; k++) st = step(st, none, t, c);
  let refused = false;
  let spin = 0;
  while (st.mode === 'air') {
    const next = step(st, { ...none, spin: 1 }, t, c);
    if (spinRefused(st, next, 1)) refused = true;
    spin = Math.max(spin, Math.abs(next.spin));
    st = next;
  }
  return { refused, spin };
}

describe('too-late spin hint', () => {
  it('asked for on the launch: the spin turns, no hint', () => {
    const r = tryAt(0);
    expect(r.refused).toBe(false);
    expect(r.spin).toBeGreaterThanOrEqual(360);
  });
  it('asked for near the top of the air and later: refused, the hint fires', () => {
    const r = tryAt(30);
    expect(r.refused).toBe(true);
    expect(r.spin).toBe(0);
  });
});
