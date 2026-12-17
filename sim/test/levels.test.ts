// Bot proof of the six levels (handoff/sim-spec.md 10.4 "bot checks", 9.4 par,
// 15 replays) on the real sim, plus par and the CPU rivals built from bot runs.
//   - finishable: the clean bot finishes on the STOCK loadout (Longboard) and
//     its recorded replay reproduces exactly (course hash, every checkpoint,
//     the end state);
//   - not trivial: an idle rider wipes out; after Sunset Cove every one of 35
//     constant lines and the yo-yo bot fail (Sunset Cove: every floor line);
//   - tubes: the loop bot takes >= 80% of the tube coins; a required loop is
//     passable on the Longboard with margin and fails without looping;
//   - pearls: every pearl is taken by some scripted run;
//   - par: levels/par.json is tools/par.ts's output and the trick bot reaches
//     it on at least one of five seeds (PAR_WRITE=1 writes the file);
//   - rivals: meta/data/rivals.json is tools/rivals.ts's output from real runs
//     (RIVALS_WRITE=1 writes it; the check re-runs part of it).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS, PAR } from '../../levels/index';
import { cleanBot, gemBot, idleBot, lineBot, loopBot, planBot, runBot, yoyoBot } from '../../tools/bots';
import { computePar } from '../../tools/par';
import { ENDLESS_SEED, RIVALS, buildRivals, endlessBoard, levelBoard, practiceSeed } from '../../tools/rivals';
import type { RivalTable } from '../../meta/src/types';
import economy from '../../meta/data/economy.json';

const LBR = economy.leaderboard;
import {
  BOARDS, DEFAULT_TUNING, EV, STOCK, applyLoadout, compileLevel, createState, decodeFrames, quantize, replayMatches, runReplay, score, step,
  type Course, type LevelData, type Replay, type Tuning,
} from '../src/index';

const root = path.resolve(__dirname, '../..');
const SLOW = 600_000;
const TUNINGS: Array<[string, Tuning]> = [['STOCK', STOCK], ['DEFAULT', DEFAULT_TUNING]];

/** Replays `r` on `c` and compares every checkpoint field by field. Returns the first difference, or ''. */
function checkpointDiff(r: Replay, c: Course): string {
  let st = createState(c, r.tuning);
  const want = new Map((r.checkpoints ?? []).map((k) => [k.tick, k]));
  for (const inp of decodeFrames(r.frames)) {
    st = step(st, quantize(inp), r.tuning, c);
    const k = want.get(st.tick);
    if (!k) continue;
    const got = { tick: st.tick, s: st.s, v: st.v, x: st.x, vx: st.vx, h: st.h, points: st.points, coins: st.coins, mode: st.mode };
    for (const f of Object.keys(k) as Array<keyof typeof k>) if (got[f] !== k[f]) return `tick ${k.tick} ${f}: ${got[f]} != ${k[f]}`;
    want.delete(st.tick);
  }
  return want.size ? `${want.size} checkpoints never reached` : '';
}

/** Course item indices of the dollars inside each tube span. */
const tubes = (c: Course): Array<{ id: string; loops: number; coins: number[] }> =>
  c.segs.filter((g) => g.close0 >= 0).map((g) => ({
    id: g.id, loops: g.tubeLoops,
    coins: c.items.map((it, i) => [it, i] as const).filter(([it]) => it.t === 'dollar' && it.s >= g.close0 && it.s < g.close1).map(([, i]) => i),
  }));

describe.each(ALL_LEVELS.map((L, i) => [L.id, L, i] as const))('%s', (_id, L: LevelData, index: number) => {
  it('the clean bot finishes on STOCK and its replay reproduces exactly', () => {
    const c = compileLevel(L, STOCK);
    const r = runBot(c, STOCK, cleanBot(c, STOCK), { record: true });
    expect(r.end.mode, `${r.end.cause} at ${Math.round(r.end.s)}`).toBe('done');
    const rep = JSON.parse(JSON.stringify(r.replay!)) as Replay;   // through JSON, as a saved replay
    expect(rep.course.hash).toBe(compileLevel(L, STOCK).hash);
    expect(rep.checkpoints!.length).toBeGreaterThan(5);
    expect(checkpointDiff(rep, compileLevel(L, rep.tuning))).toBe('');
    const end = runReplay(rep, compileLevel(L, rep.tuning));
    expect(replayMatches(rep, end)).toBe(true);
    expect(rep.expect.score).toBe(score(r.end, STOCK));
  }, SLOW);

  it('an idle rider wipes out', () => {
    for (const [, t] of TUNINGS) {
      const c = compileLevel(L, t);
      expect(runBot(c, t, idleBot()).end.mode).toBe('wiped');
    }
  });

  it(index === 0 ? 'every floor line fails' : 'all 35 constant lines and the yo-yo fail', () => {
    for (const [name, t] of TUNINGS) {
      const c = compileLevel(L, t);
      const finished: number[] = [];
      for (let xm = -17; xm <= 17; xm++) {
        if (index === 0 && Math.abs(xm) > t.floorHalf) continue;
        if (runBot(c, t, lineBot(xm, t)).end.mode === 'done') finished.push(xm);
      }
      expect(finished, `${name}: lines that finish`).toEqual([]);
      if (index > 0) expect(runBot(c, t, yoyoBot()).end.mode, `${name}: yo-yo`).toBe('wiped');
    }
  }, SLOW);

  it(index === 0 ? 'holding one side is allowed to finish the first level' : 'holding one side never finishes: any steady steer, any board', () => {
    if (index === 0) return;
    // found by the bots: a held steer used to bounce from lip air to lip air over everything
    const boards: Array<[string, Tuning]> = [...TUNINGS, ...BOARDS.map((b) => [b.id, applyLoadout(DEFAULT_TUNING, b, {}, 99, 2)] as [string, Tuning])];
    const finished: string[] = [];
    for (const [name, t] of boards) {
      const c = compileLevel(L, t);
      for (const steer of [-1, -0.75, -0.5, 0.5, 0.75, 1]) {
        if (runBot(c, t, () => ({ steer, jump: false, crouch: false, revive: false, spin: 0, flip: 0, grab: false })).end.mode === 'done') finished.push(`${name} at ${steer}`);
      }
    }
    expect(finished, 'held steers that finish').toEqual([]);
  }, SLOW);

  it('tubes: the loop bot takes >= 80% of the tube coins; a required loop needs the loop and has margin on the Longboard', () => {
    const list = tubes(compileLevel(L, DEFAULT_TUNING));
    if (!list.length) return;
    for (const [name, t] of TUNINGS) {
      const c = compileLevel(L, t);
      const got = new Set<number>();
      let opened = -1;
      let out = -1;
      const r = runBot(c, t, loopBot(c, t), {
        onStep: (st) => {
          for (const h of st.hits) got.add(h);
          if (st.ev & EV.TUBE_OPEN && opened < 0) opened = st.tick;
          if (st.ev & EV.TUBE_OUT) out = st.tick;
        },
      });
      expect(r.end.mode, `${name} loop bot: ${r.end.cause}`).toBe('done');
      for (const tb of list) {
        const share = tb.coins.filter((i) => got.has(i)).length / tb.coins.length;
        // the tube coins hang on the loop path of the default steer (sim-spec 10.2 rule 5b); the Longboard turns 0.9x
        if (name === 'DEFAULT') expect(share, `${tb.id} tube coins`).toBeGreaterThanOrEqual(0.8);
        if (tb.loops > 0) {
          // the loop is done (the tube opens) at least one second before the exit closes
          expect(opened, `${name} ${tb.id}: loop never done`).toBeGreaterThan(0);
          expect(out - opened, `${name} ${tb.id}: margin in ticks`).toBeGreaterThanOrEqual(t.tickHz);
        }
      }
      if (list.some((tb) => tb.loops > 0)) {
        // without a loop (and without the rocket, bolt or wax that open or shield a tube) the close-out takes the rider
        const nl = runBot(c, t, planBot(c, t, { noLoop: true, avoid: ['nitro', 'bolt', 'wax'] })).end;
        expect([nl.mode, nl.cause], `${name} no-loop rider`).toEqual(['wiped', 'closeout']);
      }
    }
  }, SLOW);

  it('every pearl is taken by some scripted run', () => {
    const c = compileLevel(L, STOCK);
    const pearls = c.items.filter((it) => it.t === 'pearl');
    expect(pearls.length).toBe(6);
    let mask = runBot(c, STOCK, cleanBot(c, STOCK)).end.gemMask | runBot(c, STOCK, gemBot(c, STOCK)).end.gemMask;
    for (const p of pearls) {
      if (mask & (1 << p.gem)) continue;
      mask |= runBot(c, STOCK, gemBot(c, STOCK, p.gem), { untilS: p.s + 50 }).end.gemMask;
    }
    expect(mask).toBe(0b111111);
  }, SLOW);
});

describe('par', () => {
  it('levels/par.json is tools/par.ts output, and the trick bot reaches par on one of five seeds', () => {
    const { par, rows } = computePar(ALL_LEVELS, STOCK);
    if (process.env.PAR_WRITE) fs.writeFileSync(path.join(root, 'levels', 'par.json'), JSON.stringify(par, null, 2) + '\n');
    for (const L of ALL_LEVELS) {
      const r = rows[L.id]!;
      expect(Math.max(...r.tricks), `${L.id}: trick bot best ${Math.max(...r.tricks)} < par ${r.par}`).toBeGreaterThanOrEqual(r.par);
      expect(r.par).toBeGreaterThan(r.clean);
    }
    if (!process.env.PAR_WRITE) expect(PAR, 'levels/par.json is stale: PAR_WRITE=1 npx vitest run sim/test/levels.test.ts -t par').toEqual(par);
  }, SLOW);
});

describe('rivals', () => {
  const file = path.join(root, 'meta', 'data', 'rivals.json');
  if (process.env.RIVALS_WRITE) {
    it('writes meta/data/rivals.json', () => {
      fs.writeFileSync(file, JSON.stringify(buildRivals(ALL_LEVELS), null, 1) + '\n');
    }, 3_600_000);
  }

  it('meta/data/rivals.json is a full RivalTable of real bot runs', () => {
    const table = JSON.parse(fs.readFileSync(file, 'utf8')) as RivalTable;
    expect(table.placeholder).toBeUndefined();
    expect(table.rivals).toEqual(RIVALS.map((r) => r.name));
    expect(Object.keys(table.boards).sort()).toEqual([...ALL_LEVELS.map((L) => `level:${L.id}`), 'endless'].sort());
    expect(table.practice.length).toBe(7);
    for (const rows of [...Object.values(table.boards), ...table.practice]) {
      expect(rows.map((r) => r.name).sort()).toEqual([...table.rivals].sort());
      for (const r of rows) expect(r.score).toBeGreaterThan(0);
    }
    // the shared provider's plausibility rule (economy, fairness) holds for every row
    for (const rows of [...Object.values(table.boards), ...table.practice]) {
      for (const r of rows) expect(r.score).toBeLessThanOrEqual(r.dist + LBR.plausibleCoinScore * r.coins + LBR.plausibleScorePerSecond * r.seconds);
    }
    // the rows are what the bots do: re-run two level boards, the all-time Endless board and Monday's practice
    expect(table.boards['level:sunset-cove']).toEqual(levelBoard(ALL_LEVELS[0]!));
    expect(table.boards['level:lava-tubes']).toEqual(levelBoard(ALL_LEVELS[5]!));
    expect(table.boards.endless).toEqual(endlessBoard(ALL_LEVELS, ENDLESS_SEED, false));
    expect(table.practice[0]).toEqual(endlessBoard(ALL_LEVELS, practiceSeed(0), true));
  }, SLOW);
});
