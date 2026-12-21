import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, validateReplay, type Replay } from '../src/index';

const valid = (): Replay => ({
  version: 2,
  level: 'test-level',
  tuning: { ...DEFAULT_TUNING },
  frames: [[0, 0, 0, 1]],
  expect: { ticks: 1, s: 1, score: 1, coins: 0, mode: 'ride', cause: '' },
});

describe('replay import validation', () => {
  it('accepts a well-formed replay', () => {
    expect(validateReplay(valid()).frames).toEqual([[0, 0, 0, 1]]);
  });

  it('rejects unsupported versions and missing tuning values', () => {
    expect(() => validateReplay({ ...valid(), version: 1 })).toThrow(/version/i);
    const replay = valid();
    delete (replay.tuning as Partial<typeof DEFAULT_TUNING>).tickHz;
    expect(() => validateReplay(replay)).toThrow(/tuning/i);
  });

  it('rejects invalid input ranges, flags and tick totals', () => {
    expect(() => validateReplay({ ...valid(), frames: [[101, 0, 0, 1]] })).toThrow(/input/i);
    expect(() => validateReplay({ ...valid(), frames: [[0, 0, 8, 1]] })).toThrow(/input/i);
    expect(() => validateReplay({ ...valid(), frames: [[0, 0, 0, 2]] })).toThrow(/result/i);
  });

  it('rejects unordered or out-of-range continue ticks', () => {
    expect(() => validateReplay({ ...valid(), revives: [1, 1] })).toThrow(/continue/i);
    expect(() => validateReplay({ ...valid(), revives: [2] })).toThrow(/continue/i);
  });

  it('rejects unknown tuning keys and invalid seeds', () => {
    expect(() => validateReplay({ ...valid(), tuning: { ...DEFAULT_TUNING, surprise: 1 } })).toThrow(/tuning/i);
    expect(() => validateReplay({ ...valid(), seed: -1 })).toThrow(/seed/i);
  });
});
