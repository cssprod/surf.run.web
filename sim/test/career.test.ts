// Career bots (tools/career.ts, docs/bot-plan.md item 1): seeded players live
// through the real meta-game day by day. These guards are about whether a new
// player comes back: a quick first finish, something new every early day, no
// level that stops a player for long, and missions that a player can finish.
// CAREER_WRITE=1 also writes the full 14-day report to docs/career.txt.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PROFILES, career, careerReport, type CareerResult } from '../../tools/career';

const prof = (name: string) => PROFILES.find((p) => p.name === name)!;
const cache = new Map<string, CareerResult>();
const run = (name: string, days: number): CareerResult => {
  const key = `${name}:${days}`;
  if (!cache.has(key)) cache.set(key, career(prof(name), days));
  return cache.get(key)!;
};
/** News that is earned, not the daily gift alone. */
const earned = (news: string[]) => news.filter((n) => n !== 'gift');

describe('career bots', () => {
  it('a Novice finishes Sunset Cove within 5 runs and buys something on day 1', () => {
    const r = run('Novice', 7);
    expect(r.firstFinish).toBeGreaterThan(0);
    expect(r.firstFinish).toBeLessThanOrEqual(5);
    expect(r.firstPurchase).toBeGreaterThan(0);
    expect(r.firstPurchase).toBeLessThanOrEqual(prof('Novice').runsPerDay);
  }, 120000);

  it('Novice and Beginner earn something new on each of the first 7 days', () => {
    for (const name of ['Novice', 'Beginner']) {
      const r = run(name, 7);
      for (const d of r.days) expect(earned(d.news), `${name} day ${d.day}: ${careerReport(r)}`).not.toEqual([]);
    }
  }, 180000);

  it('no campaign level stops a Novice for more than two days or a Regular for more than one', () => {
    for (const [name, days, limit] of [['Novice', 7, 2], ['Regular', 3, 1]] as const) {
      const r = run(name, days);
      const per = prof(name).runsPerDay;
      for (const [id, n] of Object.entries(r.longestFail)) expect(n, `${name} on ${id}`).toBeLessThanOrEqual(per * limit);
    }
  }, 180000);

  it('a Skilled player finishes every kind of mission it is dealt within 4 days', () => {
    const r = run('Skilled', 4);
    // missions whose goal needs Endless far beyond a 4-day player are allowed to carry
    expect(r.missionsMissed.filter((id) => id !== 'endless'), careerReport(r)).toEqual([]);
  }, 300000);

  it.runIf(process.env.CAREER_WRITE === '1')('writes the 14-day report to docs/career.txt', () => {
    const out = PROFILES.map((p) => careerReport(career(p, 14)));
    fs.writeFileSync(path.join(__dirname, '../../docs/career.txt'),
      `Career bots, 14 days each (written by CAREER_WRITE=1 npx vitest run sim/test/career.test.ts).\n\n${out.join('\n\n')}\n`);
  }, 1800000);
});
