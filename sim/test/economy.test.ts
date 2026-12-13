// Economy check (plan A3, docs/economy.md): a new player's runs until the
// cheapest paid board is affordable, for three player models and three ways of
// treating the coin doubling. Mirrors the Unity repo's EconomySim.cs /
// EconomyTests.cs (same bots, seeds, noise model and banking), so a tuning
// change here is caught before it reaches the port. The exact numbers are
// pinned to the Unity table (surf_run_android docs/economy-sim.md): if a
// tuning change moves them, update this table and the Unity side regenerates.
import { describe, expect, it } from 'vitest';
import { CAMPAIGN } from '../../levels/index';
import { linerBot, tricksterBot, type Bot } from '../../tools/bots';
import {
  BOARDS, DEFAULT_TUNING, applyBoard, compileLevel, createState, playerLevel, quantize, rng, step,
  type Course, type Input,
} from '../src/index';
import { bankRun, nextLevel, type Progress } from '../src/progression';

/** The plan gate: first board within 3 to 5 runs. */
const TARGET_MIN = 3;
const TARGET_MAX = 5;
const MAX_RUNS = 40;
const MAX_TICKS = 60 * 60 * 10;

type Mode = 'no ads' | 'always watches' | 'Remove ads';
const MODES: Mode[] = ['no ads', 'always watches', 'Remove ads'];

interface Player { name: string; bot: (c: Course, run: number) => Bot }

/**
 * A weaker player (EconomySim.Sloppy): rides the liner's line, but every so
 * often loses focus for a while and steers at random (seeded).
 */
function sloppyBot(c: Course, seed: number): Bot {
  const liner = linerBot(c);
  const rand = rng(seed);
  let until = 0;
  let drifting = false;
  let carve = 0;
  return (st): Input => {
    const b = liner(st);
    if (st.tick >= until) {
      drifting = !drifting && rand() < 0.5;
      until = st.tick + (drifting ? 20 + Math.floor(rand() * 40) : 60 + Math.floor(rand() * 120));
      carve = Math.floor(rand() * 5) / 2 - 1; // -1, -0.5, 0, 0.5, 1
    }
    return drifting && st.mode !== 'air' ? { carve, stall: false, spin: 0, grab: 0 } : b;
  };
}

const PLAYERS: Player[] = [
  { name: 'skilled (Liner)', bot: (c) => linerBot(c) },
  { name: 'tricks (Trickster)', bot: (c, run) => tricksterBot(c, 100 + run) },
  { name: 'weaker (Sloppy liner)', bot: (c, run) => sloppyBot(c, 200 + run) },
];

interface Result { player: string; mode: Mode; runsToBoard: number; runCoins: number[]; runDone: boolean[]; runFirst: boolean[]; levels: string[] }

const cheapestPaid = BOARDS.filter((b) => b.price > 0).sort((a, b) => a.price - b.price)[0]!;
const campaignIds = CAMPAIGN.map((l) => l.id);

/**
 * A new player from an empty save plays the menu's Play level each run (as
 * web/src/main.ts: nextLevel, the longboard, trickLevel from xp), banks it with
 * bankRun, and with doubling (an ad or Remove ads; the web build has neither)
 * earns the run's coins again, until the cheapest paid board is affordable.
 * A new player's very first banked run is never offered or doubled (Unity
 * Offers / GameFlow: no best score yet).
 */
function simulate(player: Player, mode: Mode): Result {
  const save: Progress = { coins: 0, xp: 0, best: {} };
  const res: Result = { player: player.name, mode, runsToBoard: -1, runCoins: [], runDone: [], runFirst: [], levels: [] };
  for (let run = 1; run <= MAX_RUNS; run++) {
    const before = save.coins;
    const first = Object.keys(save.best).length === 0;
    const level = CAMPAIGN[nextLevel(save, campaignIds)]!;
    const t = { ...applyBoard(DEFAULT_TUNING, BOARDS[0]!), trickLevel: playerLevel(save.xp) };
    const course = compileLevel(level, t);
    const bot = player.bot(course, run);
    let st = createState(course, t);
    while (st.mode !== 'done' && st.mode !== 'wiped') {
      if (st.tick >= MAX_TICKS) throw new Error(`${player.name} never ended run ${run} on ${level.id}`);
      st = step(st, quantize(bot(st)), t, course);
    }
    const reward = bankRun(save, course.id, st);
    const doubled = mode !== 'no ads' && !first;
    if (doubled && reward.coins > 0) save.coins += reward.coins;
    res.runCoins.push(save.coins - before);
    res.runDone.push(reward.done);
    res.runFirst.push(mode !== 'no ads' && first);
    res.levels.push(level.id);
    if (save.coins >= cheapestPaid.price) { res.runsToBoard = run; break; }
  }
  return res;
}

const simulateAll = (): Result[] => PLAYERS.flatMap((p) => MODES.map((m) => simulate(p, m)));
const results = simulateAll();
const get = (player: string, mode: Mode): Result => results.find((r) => r.player.startsWith(player) && r.mode === mode)!;
const each = (r: Result): string =>
  r.runCoins.map((c, i) => `${c}${r.runDone[i] ? '' : 'w'}${r.runFirst[i] ? 'f' : ''}`).join(', ');

/** surf_run_android docs/economy-sim.md: runs to the shortboard and coins each run ("w" = wiped, "f" = first run, never doubled). */
const UNITY_TABLE: Array<[string, Mode, number, string]> = [
  ['skilled', 'no ads', 4, '86, 89, 73, 107'],
  ['skilled', 'always watches', 3, '86f, 178, 146'],
  ['skilled', 'Remove ads', 3, '86f, 178, 146'],
  ['tricks', 'no ads', 6, '59, 71, 47, 81, 75w, 95w'],
  ['tricks', 'always watches', 4, '59f, 142, 94, 162'],
  ['tricks', 'Remove ads', 4, '59f, 142, 94, 162'],
  ['weaker', 'no ads', 8, '38w, 75, 19w, 36w, 38w, 70, 60, 96'],
  ['weaker', 'always watches', 5, '38wf, 150, 38w, 72w, 76w'],
  ['weaker', 'Remove ads', 5, '38wf, 150, 38w, 72w, 76w'],
];

describe('economy: runs to the first board', () => {
  it('the cheapest paid board is the shortboard at 350', () => {
    expect(cheapestPaid.id).toBe('shortboard');
    expect(cheapestPaid.price).toBe(350);
  });

  it('every model affords the board within the cap', () => {
    for (const r of results) expect(r.runsToBoard, `${r.player} / ${r.mode}`).toBeGreaterThan(0);
  });

  it('is deterministic', () => {
    expect(simulateAll()).toEqual(results);
  });

  it('doubling never makes it slower, and each run but the first banks exactly twice the coins', () => {
    for (const p of PLAYERS) {
      const none = results.find((r) => r.player === p.name && r.mode === 'no ads')!;
      for (const m of ['always watches', 'Remove ads'] as const) {
        const d = results.find((r) => r.player === p.name && r.mode === m)!;
        expect(d.runsToBoard).toBeLessThanOrEqual(none.runsToBoard);
        d.runCoins.forEach((c, i) => expect(c).toBe((i === 0 ? 1 : 2) * none.runCoins[i]!));
        expect(d.runFirst).toEqual(d.runCoins.map((_, i) => i === 0));
      }
    }
  });

  it('Remove ads equals always watching', () => {
    for (const p of PLAYERS) {
      const w = results.find((r) => r.player === p.name && r.mode === 'always watches')!;
      const a = results.find((r) => r.player === p.name && r.mode === 'Remove ads')!;
      expect(a.runsToBoard).toBe(w.runsToBoard);
      expect(a.runCoins).toEqual(w.runCoins);
    }
  });

  it(`gate: the skilled player without ads gets the first board in ${TARGET_MIN} to ${TARGET_MAX} runs`, () => {
    const r = get('skilled', 'no ads');
    expect(r.runsToBoard).toBeGreaterThanOrEqual(TARGET_MIN);
    expect(r.runsToBoard).toBeLessThanOrEqual(TARGET_MAX);
  });

  it.each(UNITY_TABLE)('matches the Unity table: %s, %s', (player, mode, runs, coins) => {
    const r = get(player, mode);
    expect({ runs: r.runsToBoard, coins: each(r) }).toEqual({ runs, coins });
  });
});
