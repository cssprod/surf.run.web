// Save progression rules (sim/src/progression.ts), used by web/src/main.ts and
// mirrored by the Unity port's Progression.cs (NextLevel, Apply).
import { describe, expect, it } from 'vitest';
import { createState, compileLevel, playerLevel, score, type SimState } from '../src/index';
import { CAMPAIGN } from '../../levels/index';
import { bankRun, campaignDone, campaignUnlocked, nextLevel, type Progress } from '../src/progression';

const ids = ['a', 'b', 'c'];
const fresh = (): Progress => ({ coins: 0, xp: 0, best: {} });
const end = (over: Partial<SimState>): SimState => ({ ...createState(compileLevel(CAMPAIGN[0]!)), ...over });

describe('progression', () => {
  it('Play starts the first unlocked unfinished campaign level, else the first', () => {
    const p = fresh();
    expect(nextLevel(p, ids)).toBe(0);
    p.best.a = { score: 10, dist: 5, done: false };
    expect(nextLevel(p, ids)).toBe(0);
    p.best.a.done = true;
    expect(nextLevel(p, ids)).toBe(1);
    expect(campaignUnlocked(p, ids, 2)).toBe(false);
    expect(campaignUnlocked(p, ids, 2, true)).toBe(true);
    p.best.b = { score: 1, dist: 1, done: true };
    p.best.c = { score: 1, dist: 1, done: true };
    expect(campaignDone(p, ids)).toBe(true);
    expect(nextLevel(p, ids)).toBe(0);
  });

  it('banks coins, xp and the best score; a worse finished run still marks the level done', () => {
    const p = fresh();
    const wipe = end({ mode: 'wiped', coins: 30, points: 400, s: 120.7 });
    const r1 = bankRun(p, 'a', wipe);
    expect(r1).toMatchObject({ coins: 30, done: false, first: true, newBest: true, wallet: 30, levelBefore: 1 });
    expect(p.xp).toBe(score(wipe));
    expect(r1.levelAfter).toBe(playerLevel(p.xp));
    expect(p.best.a).toEqual({ score: score(wipe), dist: 120, done: false });

    const r2 = bankRun(p, 'a', end({ mode: 'done', coins: 5, points: 0, s: 300 }));
    expect(r2).toMatchObject({ coins: 5, done: true, first: false, newBest: false, wallet: 35 });
    expect(p.best.a).toEqual({ score: score(wipe), dist: 120, done: true });

    const r3 = bankRun(p, 'a', end({ mode: 'wiped', coins: 0, points: 99999, s: 50 }));
    expect(r3.newBest).toBe(true);
    expect(p.best.a!.done).toBe(true); // a better wiped run keeps the finished flag
  });
});
