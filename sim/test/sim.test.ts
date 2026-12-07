import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, NO_INPUT, createState, step } from '../src/index';

describe('sim', () => {
  it('is deterministic for the same inputs', () => {
    const run = () => {
      let st = createState();
      for (let i = 0; i < 600; i++) st = step(st, NO_INPUT);
      return st;
    };
    expect(run()).toEqual(run());
  });

  it('advances distance by speed each tick', () => {
    const st = step(createState(), NO_INPUT);
    expect(st.tick).toBe(1);
    expect(st.s).toBeCloseTo(DEFAULT_TUNING.startSpeed / DEFAULT_TUNING.tickHz);
  });
});
