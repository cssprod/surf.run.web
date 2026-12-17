// The run plan of the game shell: Head Start rule (sim-spec 12) and seed choice.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, STOCK, UPGRADES, compileLevel } from '@sim';
import { dailySeed, defaultSave, isoWeek, weeklySeed, type Days, type Save } from '@meta/index';
import { CAMPAIGN } from '../../levels/index';
import { chooseSeed, courseOf, firstState, modeOf, planRun, type LevelEntry } from '../src/app/runplan';

const days: Days = { local: '2026-12-09', utc: '2026-12-09' };
const fixed = (v: number) => (): number => v;
const cove: LevelEntry = { id: CAMPAIGN[0]!.id, name: CAMPAIGN[0]!.name, data: CAMPAIGN[0]!, kind: 'level', bonus: false };
const HS = UPGRADES.find((u) => u.id === 'up.headstart')!;

function withHeadStart(level: number, on: boolean): Save {
  const s = defaultSave();
  return { ...s, upgrades: { ...s.upgrades, 'up.headstart': level }, headStartOn: on };
}

describe('seed choice', () => {
  it('levels and editor levels have no seed', () => {
    expect(chooseSeed('level', days, fixed(0.5))).toBeUndefined();
    expect(chooseSeed('custom', days, fixed(0.5))).toBeUndefined();
  });
  it('the Daily Challenge uses the UTC day seed, whatever the random source', () => {
    expect(chooseSeed('daily', days, fixed(0.1))).toBe(dailySeed('2026-12-09'));
    expect(chooseSeed('daily', days, fixed(0.9))).toBe(dailySeed('2026-12-09'));
    expect(chooseSeed('daily', { local: '2026-12-10', utc: '2026-12-09' }, fixed(0))).toBe(dailySeed('2026-12-09'));
  });
  it('the weekly wave uses the ISO week seed', () => {
    expect(chooseSeed('weekly', days, fixed(0.3))).toBe(weeklySeed(isoWeek('2026-12-09')));
  });
  it('Endless takes a fresh 31-bit seed from the random source', () => {
    expect(chooseSeed('endless', days, fixed(0))).toBe(0);
    expect(chooseSeed('endless', days, fixed(0.5))).toBe(2 ** 30);
    const s = chooseSeed('endless', days, fixed(0.999999999))!;
    expect(s).toBeLessThan(2 ** 31);
    expect(Number.isInteger(s)).toBe(true);
  });
  it('weekly is an Endless run for the meta-game', () => {
    expect(modeOf('weekly')).toBe('endless');
    expect(modeOf('daily')).toBe('daily');
  });
});

describe('Head Start rule', () => {
  const dist = (lvl: number): number => HS.keys.startDist![lvl - 1]!;

  it('applies in Endless with the switch on: start distance and rocket time of the owned level', () => {
    for (const lvl of [1, 2, 3]) {
      const p = planRun(withHeadStart(lvl, true), 'endless', days, fixed(0.25), DEFAULT_TUNING);
      expect(p.tuning.startDist).toBe(dist(lvl));
      expect(p.tuning.headStartTime).toBe(HS.keys.headStartTime![lvl - 1]);
      expect(p.kit).toContain('up.headstart');
    }
  });
  it('also on the weekly wave (an Endless run)', () => {
    expect(planRun(withHeadStart(2, true), 'weekly', days, fixed(0), DEFAULT_TUNING).tuning.startDist).toBe(dist(2));
  });
  it('never with the switch off, in levels, editor levels or the Daily Challenge', () => {
    expect(planRun(withHeadStart(3, false), 'endless', days, fixed(0), DEFAULT_TUNING).tuning.startDist).toBe(0);
    const lv = planRun(withHeadStart(3, true), 'level', days, fixed(0), DEFAULT_TUNING, cove);
    expect(lv.tuning.startDist).toBe(0);
    expect(lv.tuning.headStartTime).toBe(DEFAULT_TUNING.headStartTime); // the default, which only Endless courses use (createState)
    expect(lv.kit).not.toContain('up.headstart');
    expect(planRun(withHeadStart(3, true), 'custom', days, fixed(0), DEFAULT_TUNING, { ...cove, kind: 'custom' }).tuning.startDist).toBe(0);
    const daily = planRun(withHeadStart(3, true), 'daily', days, fixed(0), DEFAULT_TUNING);
    expect(daily.tuning).toBe(STOCK);
    expect(daily.tuning.startDist).toBe(0);
  });
  it('is a real skip: the run starts at or after the distance, on its rocket', () => {
    const p = planRun(withHeadStart(1, true), 'endless', days, fixed(0.5), DEFAULT_TUNING);
    const c = courseOf(p);
    const st = firstState(p, c);
    expect(c.endless).toBe(true);
    expect(st.s).toBeGreaterThanOrEqual(dist(1));
    expect(st.nitroT).toBe(p.tuning.headStartTime);
    const plain = planRun(withHeadStart(1, false), 'endless', days, fixed(0.5), DEFAULT_TUNING);
    expect(firstState(plain, courseOf(plain)).s).toBe(0);
  });
});

describe('courses', () => {
  it('a level plan compiles its level; the same seed gives the same Endless course', () => {
    const p = planRun(defaultSave(), 'level', days, fixed(0), DEFAULT_TUNING, cove);
    expect(courseOf(p).hash).toBe(compileLevel(CAMPAIGN[0]!, p.tuning).hash);
    const a = planRun(defaultSave(), 'daily', days, fixed(0.1), DEFAULT_TUNING);
    const b = planRun(defaultSave(), 'daily', days, fixed(0.7), DEFAULT_TUNING);
    expect(courseOf(a).hash).toBe(courseOf(b).hash);
  });
  it('the board and kit of the equipped loadout are kept for the leaderboard entry', () => {
    const s = { ...defaultSave(), boards: ['longboard', 'shortboard'], board: 'shortboard', upgrades: { 'up.magnet': 2 } };
    const p = planRun(s, 'level', days, fixed(0), DEFAULT_TUNING, cove);
    expect(p.board).toBe('shortboard');
    expect(p.kit).toEqual(['up.magnet']);
    expect(p.tuning.steerSpeed).not.toBe(DEFAULT_TUNING.steerSpeed);
  });
});
