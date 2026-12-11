// Warning chips: chosen from state, course and tuning only; at most two; each says what to do.
import { describe, expect, it } from 'vitest';
import { DEFAULT_TUNING, compileLevel, createState, halfWidth, type CItem, type Course, type SimState } from '@sim';
import { CAMPAIGN } from '../../levels/index';
import { CHIP_UI, warnChips, type Chip } from '../src/app/chips';

const t = DEFAULT_TUNING;
const base = compileLevel(CAMPAIGN[0]!, t);
const item = (o: Partial<CItem>): CItem => ({ t: 'dollar', s: 0, x: 0, air: false, h: 0, text: '', push: 0, len: 0, leap: false, gem: -1, sub: false, ...o });
function course(items: CItem[], tube?: { s0: number; s1: number; loops: number }): Course {
  const seg = { ...base.segs[0]!, s0: 0, s1: 10000, close0: tube?.s0 ?? -1, close1: tube?.s1 ?? -1, tubeLoops: tube?.loops ?? 0 };
  return { ...base, length: 10000, segs: [seg], items };
}
const keys = (st: SimState, c: Course): string[] => {
  const out: Chip[] = [];
  const n = warnChips(st, c, t, out);
  return out.slice(0, n).map((x) => x.key);
};

describe('warnChips', () => {
  it('nothing on open water', () => {
    const c = course([item({ s: 300 })]);
    expect(keys(createState(c, t), c)).toEqual([]);
  });
  it('DUCK when a leaping shark is aimed at the rider, not when it misses', () => {
    const c = course([]);
    const st = { ...createState(c, t), leapItem: 3, leapAimed: true };
    expect(keys(st, c)).toEqual(['duck']);
    expect(keys({ ...st, leapAimed: false }, c)).toEqual([]);
  });
  it('LOOP IT before and inside a tube that needs a loop, TUBE for a loop-free one, nothing once open', () => {
    const st0 = { ...createState(course([]), t), s: 900, v: 40 };
    expect(keys(st0, course([], { s0: 1000, s1: 1200, loops: 1 }))).toEqual(['loop']);
    expect(keys(st0, course([], { s0: 1000, s1: 1200, loops: 0 }))).toEqual(['tube']);
    // beyond the warning horizon (v * tubeWarn)
    expect(keys({ ...st0, s: 1000 - 40 * t.tubeWarn - 5 }, course([], { s0: 1000, s1: 1200, loops: 1 }))).toEqual([]);
    const inside = { ...st0, s: 1100, inTube: true, tubeOpen: false };
    expect(keys(inside, course([], { s0: 1000, s1: 1200, loops: 1 }))).toEqual(['loop']);
    expect(keys({ ...inside, tubeOpen: true }, course([], { s0: 1000, s1: 1200, loops: 1 }))).toEqual([]);
  });
  it('JUMP for a ramp in line, not for one far to the side', () => {
    const c = course([item({ t: 'ramp', s: 130, x: 0 })]);
    const st = { ...createState(c, t), s: 100, v: 40 };
    expect(keys(st, c)).toEqual(['jump']);
    expect(keys({ ...st, x: halfWidth(t) * 0.9 }, c)).toEqual([]);
  });
  it('an arrow to a ramp not in line while on the floor; none up a wall or once in line', () => {
    const c = course([item({ t: 'ramp', s: 1060, x: 3 })]);
    const st = { ...createState(c, t), s: 1000, v: 40, x: -2 };
    expect(keys(st, c)).toEqual(['rampr']);
    expect(keys({ ...st, x: 5.2 }, course([item({ t: 'ramp', s: 1060, x: -3 })]))).toEqual(['rampl']);
    // up a wall: going round the row
    expect(keys({ ...st, x: t.floorHalf + 2 }, c)).toEqual([]);
    // too far ahead to matter yet
    expect(keys({ ...st, s: 1060 - 40 * CHIP_UI.rampSeek - 5 }, c)).toEqual([]);
    // in line and close: JUMP, not the arrow
    expect(keys({ ...st, s: 1030, x: 3 }, c)).toEqual(['jump']);
  });
  it('HOLD ON against a gust (steer the other way) and RIDE HIGH before lightning while low', () => {
    const right = course([item({ t: 'gust', s: 130, push: 6, len: 40 })]);
    const st = { ...createState(right, t), s: 100, v: 40 };
    expect(keys(st, right)).toEqual(['holdl']);
    const left = course([item({ t: 'gust', s: 130, push: -6, len: 40 })]);
    expect(keys(st, left)).toEqual(['holdr']);
    const bolt = course([item({ t: 'bolt', s: 130 })]);
    expect(keys(st, bolt)).toEqual(['high']);
    expect(keys({ ...st, x: halfWidth(t) * 0.99 }, bolt)).toEqual([]);
  });
  it('at most two, most urgent first; none once wiped', () => {
    const c = course([item({ t: 'ramp', s: 120 }), item({ t: 'bolt', s: 130 })], { s0: 150, s1: 300, loops: 1 });
    const st = { ...createState(c, t), s: 100, v: 40, leapItem: 0, leapAimed: true };
    const k = keys(st, c);
    expect(k.length).toBe(CHIP_UI.max);
    expect(k).toEqual(['duck', 'loop']);
    expect(keys({ ...st, mode: 'wiped' }, c)).toEqual([]);
  });
});
