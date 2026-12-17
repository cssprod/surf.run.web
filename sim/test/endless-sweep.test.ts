// Endless and Daily sweeps (docs/bot-plan.md item 6). Built-only over many
// seeds: no long stretch with nothing to do once the tutorial section is
// behind, and hazards thicken as the run goes on. Played: a Regular-strength
// planner (the career bot's) over a month of Daily seeds; every Daily must be
// within a fair band of the others. SWEEP_PRINT=1 prints the numbers.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { planBot, runBot } from '../../tools/bots';
import { dailyKit, dailySeed } from '../../meta/src/daily';
import { addDays } from '../../meta/src/days';
import { DEFAULT_TUNING as T, buildEndless, cruiseAt, type Course } from '../src/index';

/** Items that ask the rider to do something (pickups do not). */
const ACT = new Set(['rock', 'coral', 'ice', 'surfer', 'jetski', 'kelp', 'jelly', 'berg', 'bolt', 'vent', 'gust', 'ramp']);
const say = (s: string): void => { if (process.env.SWEEP_PRINT === '1') process.stdout.write(`${s}\n`); };

/** Longest time (s, at cruise speed) between two things to do after the first section; tube spans count as something to do. */
function quietest(c: Course): { gap: number; at: number } {
  const from = c.segs.find((g) => g.id === 'transition-1')?.s0 ?? 0;
  const marks: number[] = [];
  for (const it of c.items) if (ACT.has(it.t) && !it.sub && it.s >= from) marks.push(it.s);
  for (const g of c.segs) if (g.close0 >= 0 && g.s0 >= from) for (let s = g.close0; s <= g.close1; s += 20) marks.push(s);
  marks.sort((a, b) => a - b);
  let gap = 0, at = 0;
  for (let i = 1; i < marks.length; i++) {
    const g = c.segs.find((x) => marks[i]! >= x.s0 && marks[i]! < x.s1) ?? c.segs[0]!;
    const sec = (marks[i]! - marks[i - 1]!) / cruiseAt(marks[i]!, g, c, T);
    if (sec > gap) { gap = sec; at = marks[i - 1]!; }
  }
  return { gap, at };
}

describe('Endless sweep', () => {
  it('500 seeds: after the first section never more than 10 s with nothing to do; hazards thicken with distance', () => {
    const gaps: number[] = [];
    const bad: string[] = [];
    const per: number[] = [];
    for (let k = 0; k < 500; k++) {
      const seed = 1 + k * 104729;
      const c = buildEndless(ALL_LEVELS, seed, T, { campaign: 5 });
      const q = quietest(c);
      gaps.push(q.gap);
      if (q.gap > 10) bad.push(`seed ${seed}: ${q.gap.toFixed(1)} s at ${Math.round(q.at)} m`);
      for (const it of c.items) if (ACT.has(it.t) && !it.sub) { const b = Math.floor(it.s / 4000); per[b] = (per[b] ?? 0) + 1 / 500; }
    }
    gaps.sort((a, b) => a - b);
    say(`quietest stretch (s): median ${gaps[250]!.toFixed(1)}, worst ${gaps[499]!.toFixed(1)}`);
    say(`things to do per 4 km: ${per.slice(0, 10).map((x) => x.toFixed(0)).join(' ')}`);
    expect(bad.slice(0, 5)).toEqual([]);
    // the first 4 km (tutorial and first biome) is the gentlest
    expect(Math.min(...per.slice(1, 8))).toBeGreaterThan(per[0]!);
  }, 300000);
});

describe('Daily fairness', () => {
  it('30 Daily seeds, each played by three Regular players (median): the hardest Daily goes at least 40% of the median distance', () => {
    const kit = dailyKit();
    const dists: number[] = [];
    let day = '2027-03-01';
    for (let k = 0; k < 30; k++) {
      const seed = dailySeed(day);
      const t = kit.tuning;
      const c = buildEndless(ALL_LEVELS, seed, t);
      // the median of three players, so one unlucky lapse does not make a seed look hard
      const three = [1, 2, 3].map((p) => runBot(c, t, planBot(c, t, { horizon: 64, seed: 100 * k + p, lapse: { every: 300, len: 42 } }), { maxTicks: 60 * 60 * 6 }));
      const ends = three.map((r) => r.end.s).sort((a, b) => a - b);
      say(`  ${day} seed ${seed}: ${ends.map(Math.round).join(', ')} (${three.map((r) => r.end.cause ?? r.end.mode).join(', ')} at ${three.map((r) => Math.round(r.end.s)).join(', ')})`);
      dists.push(ends[1]!);
      day = addDays(day, 1);
    }
    const sorted = [...dists].sort((a, b) => a - b);
    const med = sorted[15]!;
    say(`Daily distances (m): min ${Math.round(sorted[0]!)}, median ${Math.round(med)}, max ${Math.round(sorted[29]!)}`);
    expect(sorted[0]!).toBeGreaterThan(0.4 * med);
  }, 600000);
});
