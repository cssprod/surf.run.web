// Endless and Daily sweeps (docs/bot-plan.md item 6). Built-only over many
// seeds: no long stretch with nothing to do once the tutorial section is
// behind, hazards thicken as the run goes on, a forced lane change always
// leaves reaction time, power-ups come every 15 to 25 s and never twice the
// same, and every tube exit is followed by a breather. Played: a Regular-strength
// planner (the career bot's) over a month of Daily seeds; every Daily must be
// within a fair band of the others. SWEEP_PRINT=1 prints the numbers.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { planBot, runBot } from '../../tools/bots';
import { dailyKit, dailySeed } from '../../meta/src/daily';
import { addDays } from '../../meta/src/days';
import { DEFAULT_TUNING as T, ENDLESS_POWERS, buildEndless, cruiseAt, endlessSeconds, type Course } from '../src/index';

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

const STATIC = new Set(['rock', 'coral', 'kelp']);
const HARD = new Set(['rock', 'coral', 'kelp', 'ice', 'surfer', 'jetski', 'jelly', 'berg', 'bolt', 'gust']);
type Iv = [number, number];

/** Free intervals of the floor [-a, a] between hazards of half width hw at xs. */
function freeOf(xs: number[], a: number, hw: number): Iv[] {
  const bl = xs.map((x) => [x - hw, x + hw] as Iv).sort((p, q) => p[0] - q[0]);
  const out: Iv[] = [];
  let cur = -a;
  for (const [l, h] of bl) {
    if (l > cur) out.push([cur, Math.min(l, a)]);
    cur = Math.max(cur, h);
    if (cur >= a) break;
  }
  if (cur < a) out.push([cur, a]);
  return out.filter(([l, h]) => h > l);
}

/**
 * Reaction time: rows of static hazards on the floor (within 1 m of each
 * other), after the first section; a row forces a lane change when it shares
 * no free floor 3 m wide with the row before. Returns the seconds at cruise
 * before each forced change. Rows the rider flies over (within a ramp or vent
 * flight) are skipped and reset the chain.
 */
function forcedMoves(c: Course): number[] {
  const from = c.segs.find((g) => g.id === 'transition-1')!.s0;
  const rows: Array<{ s: number; xs: number[] }> = [];
  for (const h of c.items) {
    if (!STATIC.has(h.t) || h.sub || h.s < from || Math.abs(h.x) > T.floorHalf) continue;
    const last = rows[rows.length - 1];
    if (last && h.s - last.s <= 1) last.xs.push(h.x); else rows.push({ s: h.s, xs: [h.x] });
  }
  const launchers = c.items.filter((i) => i.t === 'ramp' || i.t === 'vent').map((i) => i.s);
  const flight = 2 * T.rampVy / T.gravity;
  const out: number[] = [];
  let prev: Iv[] | null = null;
  let prevS = 0;
  for (const row of rows) {
    if (launchers.some((ls) => row.s >= ls && endlessSeconds(ls, row.s, T) <= flight)) { prev = null; continue; }
    const g = c.segs.find((x) => row.s >= x.s0 && row.s < x.s1)!;
    const f = freeOf(row.xs, T.floorHalf, T.hitHalfWidth / g.scale);
    if (prev && !prev.some(([l, h]) => f.some(([l2, h2]) => Math.min(h, h2) - Math.max(l, l2) >= 3))) out.push(endlessSeconds(prevS, row.s, T));
    prev = f;
    prevS = row.s;
  }
  return out;
}

describe('Endless pacing sweep', () => {
  it('500 seeds: reaction time >= 1 s before every forced lane change; power-ups every 15-25 s, no repeats, led in by coins; a breather after every tube', () => {
    const react: number[] = [];
    const gaps: number[] = [];
    const bad: string[] = [];
    const kinds: Record<string, number> = {};
    for (let k = 0; k < 500; k++) {
      const seed = 1 + k * 104729;
      const c = buildEndless(ALL_LEVELS, seed, T, { campaign: 5 });
      for (const r of forcedMoves(c)) { react.push(r); if (r < 1) bad.push(`seed ${seed}: forced move after ${r.toFixed(2)} s`); }
      const pw = c.items.filter((i) => ENDLESS_POWERS.includes(i.t));
      let prevS = 0;
      let last = '';
      for (const p of pw) {
        const g = endlessSeconds(prevS, p.s, T);
        gaps.push(g);
        kinds[p.t] = (kinds[p.t] ?? 0) + 1;
        if (g < T.endlessPowerMin - 1e-6 || g > T.endlessPowerMax + 1e-6) bad.push(`seed ${seed}: power-up ${g.toFixed(1)} s after the last at ${Math.round(p.s)} m`);
        if (p.t === last) bad.push(`seed ${seed}: ${p.t} twice in a row at ${Math.round(p.s)} m`);
        const lead = c.items.filter((i) => i.t === 'dollar' && !i.air && i.x === p.x && i.s < p.s && i.s >= p.s - 6 * T.endlessPowerLead - 0.01);
        if (lead.length < T.endlessPowerLead) bad.push(`seed ${seed}: ${p.t} at ${Math.round(p.s)} m has ${lead.length} lead-in coins`);
        // the lane is clear from the first lead-in coin to half a second past the power-up
        const v = cruiseAt(p.s, c.segs[0]!, c, T);
        for (const h of c.items) {
          if (!HARD.has(h.t) || h.sub || h.s < p.s - 6 * T.endlessPowerLead - 0.5 * v || h.s > p.s + 0.5 * v) continue;
          if (Math.abs(h.x - p.x) < 2.5 || ['ice', 'surfer', 'jetski', 'berg', 'gust'].includes(h.t)) bad.push(`seed ${seed}: ${h.t} in the lane of the ${p.t} at ${Math.round(p.s)} m`);
        }
        last = p.t;
        prevS = p.s;
      }
      // the power-ups reach the end of the course
      if (c.length - prevS > 2 * T.endlessPowerMax * T.endlessV4) bad.push(`seed ${seed}: no power-up for the last ${Math.round(c.length - prevS)} m`);
      for (const g of c.segs) {
        if (g.close0 < 0) continue;
        for (const h of c.items) {
          if (HARD.has(h.t) && !h.sub && h.s > g.close1 && endlessSeconds(g.close1, h.s, T) <= T.endlessBreather) bad.push(`seed ${seed}: ${h.t} ${endlessSeconds(g.close1, h.s, T).toFixed(2)} s after the tube exit at ${Math.round(g.close1)} m`);
        }
      }
    }
    react.sort((a, b) => a - b);
    gaps.sort((a, b) => a - b);
    say(`forced lane changes: ${react.length}, reaction time min ${react[0]?.toFixed(2)} s, median ${react[react.length >> 1]?.toFixed(2)} s`);
    say(`power-up gaps (s): min ${gaps[0]!.toFixed(1)}, median ${gaps[gaps.length >> 1]!.toFixed(1)}, max ${gaps[gaps.length - 1]!.toFixed(1)}; ${JSON.stringify(kinds)}`);
    expect(bad.slice(0, 8)).toEqual([]);
    expect(react.length).toBeGreaterThan(100);
    for (const k of ENDLESS_POWERS) expect(kinds[k] ?? 0).toBeGreaterThan(gaps.length / 10);
  }, 300000);
});

describe('Daily fairness', () => {
  it('30 Daily seeds, each played by five Regular players (median): the hardest Daily goes at least 40% of the median distance', () => {
    const kit = dailyKit();
    const dists: number[] = [];
    let day = '2027-03-01';
    for (let k = 0; k < 30; k++) {
      const seed = dailySeed(day);
      const t = kit.tuning;
      const c = buildEndless(ALL_LEVELS, seed, t);
      // the median of five players, so unlucky lapses (about one run in thirteen wipes out in the
      // first 3 km, at the same rate before and after the M3 pacing) do not make a seed look hard
      const players = [1, 2, 3, 4, 5].map((p) => runBot(c, t, planBot(c, t, { horizon: 64, seed: 100 * k + p, lapse: { every: 300, len: 42 } }), { maxTicks: 60 * 60 * 6 }));
      const ends = players.map((r) => r.end.s).sort((a, b) => a - b);
      say(`  ${day} seed ${seed}: ${ends.map(Math.round).join(', ')} (${players.map((r) => r.end.cause ?? r.end.mode).join(', ')} at ${players.map((r) => Math.round(r.end.s)).join(', ')})`);
      dists.push(ends[2]!);
      day = addDays(day, 1);
    }
    const sorted = [...dists].sort((a, b) => a - b);
    const med = sorted[15]!;
    say(`Daily distances (m): min ${Math.round(sorted[0]!)}, median ${Math.round(med)}, max ${Math.round(sorted[29]!)}`);
    expect(sorted[0]!).toBeGreaterThan(0.4 * med);
  }, 600000);
});
