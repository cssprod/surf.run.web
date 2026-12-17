// Endless guarantees (handoff/sim-spec.md section 11) on 20 fixed seeds to
// endlessTotal, and a STOCK bot past 12,000 m (the Daily Challenge gold medal)
// whose replay reproduces exactly.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { cleanBot, runBot } from '../../tools/bots';
import { lintCourse } from '../../tools/level-lint';
import { dailySeed } from '../../meta/src/daily';
import { DEFAULT_TUNING as T, STOCK, buildEndless, replayMatches, runReplay, type Course, type Replay } from '../src/index';

const SEEDS = Array.from({ length: 20 }, (_, i) => (i + 1) * 7919);

interface Tube { i: number; start: number; c0: number; c1: number; loops: number; section: number }

/** Tubes in authored metres along the course (the spacing rules of section 11 are in authored metres). */
function tubesOf(c: Course): { tubes: Tube[]; start: number[]; len: number[] } {
  const start: number[] = [];
  const len: number[] = [];
  let S = 0;
  let section = -1;
  const tubes: Tube[] = [];
  c.segs.forEach((g, i) => {
    start.push(S);
    len.push((g.s1 - g.s0) / g.ls);
    if (g.id.startsWith('transition-')) section = Number(g.id.slice('transition-'.length));
    if (g.close0 >= 0) {
      tubes.push({ i, start: S, c0: S + (g.close0 - g.s0) / g.ls, c1: S + (g.close1 - g.s0) / g.ls, loops: g.tubeLoops, section });
    }
    S += len[i]!;
  });
  return { tubes, start, len };
}

describe.each(SEEDS)('seed %i', (seed) => {
  const c = buildEndless(ALL_LEVELS, seed, T, { campaign: 5 });

  it('opens on a quiet coin lead: no ramp in transition-0', () => {
    const g = c.segs[0]!;
    expect(g.id).toBe('transition-0');
    expect(c.items.filter((it) => it.s < g.s1 && it.t === 'ramp')).toEqual([]);
  });

  it('is the same course every time', () => {
    expect(buildEndless(ALL_LEVELS, seed, T, { campaign: 5 }).hash).toBe(c.hash);
    expect(c.length).toBeGreaterThanOrEqual(T.endlessTotal);
  });

  it('tube spacing: the first tube not before endlessTubeMinGap and loop-free, no two closer than the minimum, no gap beyond the bound', () => {
    const { tubes, len } = tubesOf(c);
    expect(tubes.length).toBeGreaterThan(10);
    const first = tubes[0]!;
    // the start counts as a tube exit: a first run is not thrown into a tube in its first seconds
    expect(first.start).toBeGreaterThanOrEqual(T.endlessTubeMinGap);
    expect(first.c0).toBeLessThanOrEqual(T.endlessTubeMaxGap + len[first.i - 1]! + (first.c0 - first.start));
    for (const tb of tubes) expect(tb.loops, `tube in section ${tb.section}`).toBe(tb.section >= T.endlessLoopFromBiome ? 1 : 0);
    for (let k = 1; k < tubes.length; k++) {
      const p = tubes[k - 1]!;
      const q = tubes[k]!;
      expect(q.start - p.c1, `gap before tube ${k}`).toBeGreaterThanOrEqual(T.endlessTubeMinGap);
      // the last chunk laid while the gap was still under the maximum, plus a transition when a section ends there
      const before = c.segs[q.i - 1]!.id.startsWith('transition-') ? len[q.i - 2]! + len[q.i - 1]! : len[q.i - 1]!;
      expect(q.c0 - p.c1, `gap before tube ${k}`).toBeLessThanOrEqual(T.endlessTubeMaxGap + before + (q.c0 - q.start));
    }
  });

  it('the static checks of 10.4 hold at cruiseAt across joins and mirrors (slack endlessLintSlack), tubes last 1.6 Longboard loops', () => {
    const { fails, airCoins } = lintCourse(c, T, T.endlessLintSlack);
    expect(fails.map((f) => `${f.rule} @${Math.round(f.s)}: ${f.msg}`)).toEqual([]);
    expect(airCoins).toEqual([]);
  });
});

describe('a STOCK bot on the Daily course', () => {
  it('passes 12,000 m and its replay reproduces exactly', () => {
    const seed = dailySeed('2026-01-05');
    const c = buildEndless(ALL_LEVELS, seed, STOCK, { campaign: 5 });
    const r = runBot(c, STOCK, cleanBot(c, STOCK), { untilS: 12_000, record: true, mode: 'daily', seed });
    expect(r.end.mode === 'ride' || r.end.mode === 'air', `${r.end.mode} ${r.end.cause} at ${Math.round(r.end.s)}`).toBe(true);
    expect(r.end.s).toBeGreaterThanOrEqual(12_000);
    const rep = JSON.parse(JSON.stringify(r.replay!)) as Replay;
    const again = buildEndless(ALL_LEVELS, rep.seed!, rep.tuning, { campaign: 5, total: rep.course.total });
    expect(again.hash).toBe(rep.course.hash);
    expect(replayMatches(rep, runReplay(rep, again))).toBe(true);
  }, 600_000);
});
