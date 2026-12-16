import { describe, expect, it } from 'vitest';
import { applyRun, claimDaily, dailyDue, newMeta } from '../src/missions';

const run = { dist: 0, tricks: 0, coins: 0, combo: 0, runs: 1, score: 0 };

describe('missions', () => {
  it('cumulative missions add up; finishing the set raises the multiplier', () => {
    const m = newMeta();
    const huge = { dist: 1e6, tricks: 1e6, coins: 1e6, combo: 99, runs: 1e6, score: 1e9 };
    expect(applyRun(m, run).levelUp).toBe(false);
    const r = applyRun(m, huge);
    expect(r.levelUp).toBe(true);
    expect(m.mult).toBe(2);
    expect(m.missions.every((x) => x.have === 0)).toBe(true);
  });
});

describe('daily', () => {
  it('streak advances on consecutive days and resets after a miss', () => {
    const m = newMeta();
    const d1 = dailyDue(m, '2026-12-01')!;
    expect(d1.day).toBe(0);
    claimDaily(m, '2026-12-01', d1.day);
    expect(dailyDue(m, '2026-12-01')).toBeNull();
    const d2 = dailyDue(m, '2026-12-02')!;
    expect(d2.day).toBe(1);
    claimDaily(m, '2026-12-02', d2.day);
    expect(dailyDue(m, '2026-12-04')!.day).toBe(0);
  });
});
