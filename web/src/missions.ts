// Missions (3 active; finishing all three raises the score multiplier) and the
// daily login calendar. Meta game only: nothing here touches the sim.
import CATALOG from '../../sim/data/catalog.json';

export type Stat = 'dist' | 'tricks' | 'coins' | 'combo' | 'runs' | 'score';
/** Totals for one run. Cumulative stats (tricks, runs) add up across runs. */
export type RunStats = Record<Stat, number>;
const CUMULATIVE: Stat[] = ['tricks', 'runs'];

export interface Mission { stat: Stat; goal: number; text: string; have: number }
export interface MetaSave {
  /** score multiplier, starts at 1 */
  mult: number;
  missions: Mission[];
  /** daily calendar: next day index (0..6) and the local date last claimed */
  dailyDay: number;
  dailyDate: string;
}

const T = CATALOG.missions as Array<{ stat: Stat; text: string; goal: number }>;

function make(set: number, k: number): Mission {
  const tpl = T[((set - 1) * 3 + k) % T.length]!;
  const goal = Math.round(tpl.goal * (1 + CATALOG.missionGoalGrowth * (set - 1)));
  return { stat: tpl.stat, goal, text: tpl.text.replace('{n}', String(goal)), have: 0 };
}

export function newMeta(): MetaSave {
  return { mult: 1, missions: [0, 1, 2].map((k) => make(1, k)), dailyDay: 0, dailyDate: '' };
}

/** Apply a finished run. Returns the missions completed by it and whether the set rolled over. */
export function applyRun(m: MetaSave, r: RunStats): { done: Mission[]; levelUp: boolean } {
  const done: Mission[] = [];
  for (const x of m.missions) {
    if (x.have >= x.goal) continue;
    x.have = CUMULATIVE.includes(x.stat) ? x.have + r[x.stat] : Math.max(x.have, r[x.stat]);
    if (x.have >= x.goal) { x.have = x.goal; done.push(x); }
  }
  const levelUp = m.missions.every((x) => x.have >= x.goal) && m.mult < CATALOG.multiplierMax;
  if (levelUp) {
    m.mult += 1;
    m.missions = [0, 1, 2].map((k) => make(m.mult, k));
  }
  return { done, levelUp };
}

/** Today's reward if not claimed yet, else null. `today` is a local YYYY-MM-DD. */
export function dailyDue(m: MetaSave, today: string): { day: number; coins: number; gems: number } | null {
  if (m.dailyDate === today) return null;
  const yesterday = new Date(`${today}T12:00:00`);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  const streak = m.dailyDate === yesterdayKey;
  const day = streak ? m.dailyDay % CATALOG.daily.length : 0;
  const r = CATALOG.daily[day] as { coins?: number; gems?: number };
  return { day, coins: r.coins ?? 0, gems: r.gems ?? 0 };
}

export function claimDaily(m: MetaSave, today: string, day: number): void {
  m.dailyDate = today;
  m.dailyDay = day + 1;
}
