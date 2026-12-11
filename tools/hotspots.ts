// Hot spots (docs/bot-plan.md item 7): where a human-like player wipes out.
// A first-time player does two things the planner bots do not: follows the
// coins, and sees a hazard late and reacts late. This bot is the planner with
// a high coin value, short sight (`horizon`) and its inputs delayed by
// `delay` ticks (reaction time). Every wipeout is counted at its metre (the
// same metre is the same obstacle, as in tools/beta-report.mjs), then the run
// goes on with a revive, so one run finds every spot that catches it.
// Checked against the first beta log: on the levels the tester played it
// should rank his repeat spots (Sunset Cove 609 m and 1312 m, Coral Shallows
// 343 m) high.
import {
  NO_INPUT, compileLevel, createState, fnv1a32, quantize, step,
  type Course, type Input, type LevelData, type Tuning,
} from '../sim/src/index';
import { planBot, type Bot } from './bots';

export interface HotspotOpts {
  seeds?: number;
  /** planner sight in ticks (0.4 s at 60 Hz) */
  horizon?: number;
  /** reaction delay in ticks (0.25 s) */
  delay?: number;
  /** value of a coin (the planner's default is 10): high = follows the coins */
  coin?: number;
}

/** Inputs reach the sim `d` ticks after the bot chose them. */
export function delayed(bot: Bot, d: number): Bot {
  const q: Input[] = [];
  return (st) => {
    q.push(bot(st));
    return q.length > d ? q.shift()! : NO_INPUT;
  };
}

export interface Hotspots {
  level: string;
  runs: number;
  /** wipeouts over all runs */
  wipes: number;
  /** metre -> wipeouts there, most first */
  spots: Array<{ m: number; n: number; cause: string }>;
}

/** Wipe spots of a level for a coin-following, late-reacting player. */
export function hotspots(L: LevelData, base: Tuning, par: number, o: HotspotOpts = {}): Hotspots {
  const t: Tuning = Object.freeze({ ...base, reviveMax: 1000 });
  const c: Course = compileLevel(L, t, par);
  const seeds = o.seeds ?? 12;
  const at = new Map<number, { n: number; cause: string }>();
  let wipes = 0;
  for (let k = 0; k < seeds; k++) {
    const seed = fnv1a32(`hot:${L.id}:${k}`);
    const bot = delayed(planBot(c, t, {
      horizon: o.horizon ?? 24, every: 4, seed, coin: o.coin ?? 60,
      lapse: { every: 400, len: 30 },
    }), o.delay ?? 15);
    let st = createState(c, t);
    while (st.tick < 60 * 60 * 8) {
      if (st.mode === 'wiped') {
        const m = Math.floor(st.s);
        const e = at.get(m) ?? { n: 0, cause: String(st.cause) };
        e.n += 1;
        at.set(m, e);
        wipes += 1;
        st = step(st, quantize({ ...NO_INPUT, revive: true }), t, c);
        continue;
      }
      if (st.mode !== 'ride' && st.mode !== 'air') break;
      st = step(st, quantize(bot(st)), t, c);
    }
  }
  const spots = [...at].map(([m, e]) => ({ m, n: e.n, cause: e.cause })).sort((a, b) => b.n - a.n || a.m - b.m);
  return { level: L.id, runs: seeds, wipes, spots };
}

/** One line per level: wipes per run and the top spots. */
export function hotspotLine(h: Hotspots, top = 6): string {
  return `${h.level}: ${(h.wipes / h.runs).toFixed(1)} wipes a run; ${h.spots.slice(0, top).map((s) => `${s.m} m x${s.n} (${s.cause})`).join(', ')}`;
}
