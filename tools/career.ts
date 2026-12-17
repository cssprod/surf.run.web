// Career bots (docs/bot-plan.md, item 1): seeded players who live through the
// real meta-game day by day. Each day they open the game (openDay), claim the
// gift, play a few runs on real courses through the real sim, settle every run
// with settleRun, take free revives and spend coins in the shop, exactly as the
// app does. Nothing here decides a reward: it only plays and records.
//
// What it measures is what decides whether a new player comes back: runs to the
// first finish, first star and first purchase; the day each level opens; levels
// where a player is stuck; missions that are dealt but never finished; days on
// which nothing new happened.
import {
  ALL_LEVELS, CAMPAIGN, PAR,
} from '../levels/index';
import {
  buildEndless, compileLevel, fnv1a32, step, summarize, quantize, createState,
  type Course, type SimState, type Tuning, type LevelData, type RunMode,
} from '../sim/src/index';
import {
  RIVALS, addDays, buy, claimGift, dailySeed, equip, isUnlocked, openDay, payRevive,
  revivePrice, runLoadout, settleRun, shopItems, starCount, defaultSave, missionDef,
} from '../meta/src/index';
import type { Save, SettleReport } from '../meta/src/types';
import { planBot, type AirMode } from './bots';

export interface Profile {
  name: string;
  /** planner sight in ticks: shorter is a weaker player */
  horizon: number;
  /** a lapse on average every this many ticks (at 35 m/s), for this many ticks */
  lapseEvery: number; lapseLen: number;
  tricks: boolean;
  runsPerDay: number;
}

export const PROFILES: Profile[] = [
  { name: 'Novice', horizon: 30, lapseEvery: 90, lapseLen: 50, tricks: false, runsPerDay: 3 },
  { name: 'Beginner', horizon: 44, lapseEvery: 150, lapseLen: 45, tricks: false, runsPerDay: 4 },
  { name: 'Regular', horizon: 64, lapseEvery: 300, lapseLen: 42, tricks: false, runsPerDay: 6 },
  { name: 'Skilled', horizon: 88, lapseEvery: 700, lapseLen: 38, tricks: true, runsPerDay: 8 },
];

const TRICK_AIRS: AirMode[] = ['spin', 'spingrab', 'grab', 'flip', 'spin'];
const MAX_TICKS = 60 * 60 * 6;

export interface RunLog {
  day: number; run: number; kind: 'level' | 'endless' | 'daily'; level: string;
  finished: boolean; dist: number; score: number; cause: string; revives: number;
  coins: number; stars: number; unlocked: string[]; bought: string[];
  missions: string[]; levelUps: number;
}

export interface DayLog {
  day: number; runs: number;
  /** something new: a level opened, a star, a level-up, a purchase, a medal, an item, a mission */
  news: string[];
  missionsDealt: string[]; missionsDone: string[];
  coins: number; gems: number;
}

export interface CareerResult {
  profile: string;
  runs: RunLog[]; days: DayLog[];
  /** run index (1-based) of the first finish, star, purchase; 0 = never */
  firstFinish: number; firstStar: number; firstPurchase: number;
  /** day (1-based) each campaign level first opened; 0 = never */
  opened: Record<string, number>;
  /** most consecutive failed runs on one level, per level */
  longestFail: Record<string, number>;
  /** mission ids dealt that were never finished */
  missionsMissed: string[];
  save: Save;
}

function courseFor(kind: RunLog['kind'], L: LevelData | null, t: Tuning, seed: number): Course {
  if (kind === 'level') return compileLevel(L!, t, PAR[L!.id] ?? 0);
  return buildEndless(ALL_LEVELS, seed, t, { campaign: CAMPAIGN.length });
}

/** What the player picks next: the newest open unfinished level, else the open level with fewest stars. */
function pickLevel(save: Save, failStreak: Record<string, number>): LevelData {
  const open = ALL_LEVELS.filter((L) => isUnlocked(save, L.id));
  const todo = open.filter((L) => !save.best[L.id]?.done);
  if (todo.length) return todo[todo.length - 1]!;
  return [...open].sort((a, b) => starCount(save.best[a.id]) - starCount(save.best[b.id]) || (failStreak[a.id] ?? 0) - (failStreak[b.id] ?? 0))[0]!;
}

/** Spends like a sensible player: the cheapest affordable upgrade, then a new board when it costs more than the one ridden. */
function shop(save: Save): { save: Save; bought: string[] } {
  const bought: string[] = [];
  for (let guard = 0; guard < 20; guard++) {
    const items = shopItems(save).filter((i) => i.canBuy && (i.entry.kind === 'upgrade' || i.entry.kind === 'board'));
    if (!items.length) break;
    items.sort((a, b) => a.price!.coins + a.price!.gems * 100 - (b.price!.coins + b.price!.gems * 100));
    const pick = items[0]!;
    const r = buy(save, pick.entry.id);
    if (!r.ok) break;
    save = r.save;
    bought.push(pick.entry.id);
    if (pick.entry.kind === 'board') save = equip(save, pick.entry.id).save;
  }
  return { save, bought };
}

function play(c: Course, t: Tuning, p: Profile, seed: number, save: Save, mode: RunMode, local: string): { end: SimState; save: Save } {
  const bot = planBot(c, t, {
    horizon: p.horizon, seed, lapse: { every: p.lapseEvery, len: p.lapseLen },
    ...(p.tricks ? { arm: true, air: TRICK_AIRS } : {}),
  });
  let st = createState(c, t);
  while (st.tick < MAX_TICKS) {
    if (st.mode === 'wiped') {
      // take a revive only when it is free (a beginner never spends gems on one)
      const offer = revivePrice(save, mode, local, st.revives, t.reviveMax);
      if (!offer.offer || !offer.free) break;
      const r = payRevive(save, mode, local, st.revives, t.reviveMax);
      if (!r.ok) break;
      save = r.save;
      st = step(st, quantize({ steer: 0, jump: false, crouch: false, revive: true, spin: 0, flip: 0, grab: false }), t, c);
      continue;
    }
    if (st.mode !== 'ride' && st.mode !== 'air') break;
    st = step(st, quantize(bot(st)), t, c);
  }
  return { end: st, save };
}

function news(r: SettleReport, bought: string[]): string[] {
  const n: string[] = [];
  for (const u of r.unlocked) n.push(`open ${u}`);
  if (r.stars) n.push('star');
  for (const l of r.levelUps) n.push(`level ${l.level}`);
  for (const b of bought) n.push(`buy ${b}`);
  if (r.medal && r.medal.medal > r.medal.before) n.push(`medal ${r.medal.medal}`);
  for (const i of r.items) n.push(`item ${i}`);
  for (const m of r.missions) n.push(`mission ${m.id}`);
  for (const a of r.achievements) n.push(`achievement ${a.id}`);
  if (r.tricksUnlocked.length) n.push(`tricks ${r.tricksUnlocked.join(',')}`);
  return n;
}

/** One player's first `days` days. Deterministic from the profile and `start`. */
export function career(p: Profile, days: number, start = '2027-03-01'): CareerResult {
  let save = defaultSave();
  const runs: RunLog[] = [];
  const dayLogs: DayLog[] = [];
  const opened: Record<string, number> = { [CAMPAIGN[0]!.id]: 1 };
  const longestFail: Record<string, number> = {};
  const failStreak: Record<string, number> = {};
  const dealt = new Set<string>(), finished = new Set<string>();
  let firstFinish = 0, firstStar = 0, firstPurchase = 0, n = 0;

  for (let d = 0; d < days; d++) {
    const local = addDays(start, d);
    const daysArg = { local, utc: local };
    save = openDay(save, local).save;
    const gift = claimGift(save, local);
    save = gift.save;
    const dayNews: string[] = gift.ok ? ['gift'] : [];
    const dealtToday = save.daily.missions.map((m) => m.id);
    dealtToday.forEach((id) => dealt.add(id));
    const shopped = shop(save);
    save = shopped.save;
    if (shopped.bought.length) { dayNews.push(...shopped.bought.map((b) => `buy ${b}`)); if (!firstPurchase) firstPurchase = n + 1; }
    let dailyDone = false;
    let lastWasLevel = false;

    for (let k = 0; k < p.runsPerDay; k++) {
      n++;
      let kind: RunLog['kind'] = 'level';
      let L: LevelData | null = pickLevel(save, failStreak);
      // a stuck player (two fails in a row) presses Play, which is Endless, before trying the level again
      // (the Daily instead once a day after five)
      if ((failStreak[L.id] ?? 0) >= 5 && isUnlocked(save, 'daily') && !dailyDone) { kind = 'daily'; L = null; }
      else if ((failStreak[L.id] ?? 0) >= 2 && lastWasLevel && isUnlocked(save, 'endless')) { kind = 'endless'; L = null; }
      // a player follows an open Endless mission once a day (the mission card says where to go)
      const wantsEndless = save.daily.missions.some((m) => !m.done && missionDef(m.id)?.text.includes('Endless'));
      if (kind === 'level' && wantsEndless && k === 1 && isUnlocked(save, 'endless')) { kind = 'endless'; L = null; }
      const wantsDaily = save.daily.missions.some((m) => !m.done && missionDef(m.id)?.stat === 'daily');
      if (kind === 'level' && wantsDaily && !dailyDone && k === 2 && isUnlocked(save, 'daily')) { kind = 'daily'; L = null; }
      if (kind === 'daily') dailyDone = true;
      lastWasLevel = kind === 'level';
      const mode: RunMode = kind;
      const lo = runLoadout(save, mode);
      const seed = kind === 'daily' ? dailySeed(local) : fnv1a32(`career:${p.name}:${n}`);
      const c = courseFor(kind, L, lo.tuning, seed);
      const out = play(c, lo.tuning, p, fnv1a32(`career-bot:${p.name}:${n}`), save, mode, local);
      save = out.save;
      const sum = summarize(out.end, c, lo.tuning, mode, kind === 'level' ? undefined : seed);
      const settled = settleRun(save, sum, Date.UTC(2027, 2, 1) + d * 86400000 + k * 60000, daysArg, { rivals: RIVALS });
      save = settled.save;
      const r = settled.report;
      const sh = shop(save);
      save = sh.save;
      if (sh.bought.length && !firstPurchase) firstPurchase = n;
      if (sum.finished && kind === 'level' && !firstFinish) firstFinish = n;
      if (r.stars && !firstStar) firstStar = n;
      for (const u of r.unlocked) if (!(u in opened)) opened[u] = d + 1;
      for (const m of r.missions) finished.add(m.id);
      if (kind === 'level') {
        const id = L!.id;
        failStreak[id] = sum.finished ? 0 : (failStreak[id] ?? 0) + 1;
        longestFail[id] = Math.max(longestFail[id] ?? 0, failStreak[id]!);
      }
      dayNews.push(...news(r, sh.bought));
      runs.push({
        day: d + 1, run: n, kind, level: c.id, finished: sum.finished, dist: sum.dist, score: sum.score,
        cause: String(sum.cause ?? ''), revives: sum.revives, coins: r.coins, stars: r.stars,
        unlocked: r.unlocked, bought: sh.bought, missions: r.missions.map((m) => m.id), levelUps: r.levelUps.length,
      });
    }
    dayLogs.push({
      day: d + 1, runs: p.runsPerDay, news: dayNews, missionsDealt: dealtToday,
      missionsDone: save.daily.missions.filter((m) => m.done).map((m) => m.id), coins: save.coins, gems: save.gems,
    });
  }
  const missionsMissed = [...dealt].filter((id) => !finished.has(id));
  return { profile: p.name, runs, days: dayLogs, firstFinish, firstStar, firstPurchase, opened, longestFail, missionsMissed, save };
}

/** Plain-text report of one career (for the console and docs). */
export function careerReport(r: CareerResult): string {
  const lines = [`== ${r.profile}: ${r.runs.length} runs over ${r.days.length} days`];
  lines.push(`first finish run ${r.firstFinish || 'never'}, first star run ${r.firstStar || 'never'}, first purchase run ${r.firstPurchase || 'never'}`);
  lines.push(`opened: ${Object.entries(r.opened).map(([k, v]) => `${k} d${v}`).join(', ')}`);
  lines.push(`longest fail streak: ${Object.entries(r.longestFail).map(([k, v]) => `${k} ${v}`).join(', ')}`);
  lines.push(`missions never finished: ${r.missionsMissed.map((id) => `${id} (${missionDef(id)?.text ?? '?'})`).join('; ') || 'none'}`);
  for (const d of r.days) {
    const finishes = r.runs.filter((x) => x.day === d.day && x.finished).length;
    lines.push(`day ${d.day}: ${finishes}/${d.runs} finished, coins ${d.coins} gems ${d.gems}; ${d.news.length ? d.news.join(', ') : 'NOTHING NEW'}`);
  }
  return lines.join('\n');
}
