import { expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { compileLevel, createState, EV, NO_INPUT, step, STOCK } from '../src/index';
import { land } from '../src/tricks';

it('a hop clears the prior trick cue without changing score or repetition history', () => {
  const st = createState(compileLevel(ALL_LEVELS[0]!, STOCK), STOCK);
  st.launch = 'lip';
  st.spin = 360;
  land(st, 17, STOCK);
  expect(st.lastTrick).toBeGreaterThan(0);
  const { points, prevLabel, combo } = st;
  expect(prevLabel).toMatch(/^Clean /);
  st.launch = 'hop';
  land(st, 17, STOCK);
  expect(st).toMatchObject({ points, prevLabel, combo, nTricks: 1, lastTrick: 0, lastLabel: '' });
});

it('a missed rock scores once while a direct collision scores nothing', () => {
  const level = compileLevel(ALL_LEVELS[0]!, STOCK);
  const rock = level.items.find(i => i.t === 'rock')!;
  const at = (x: number) => ({ ...level, items: [{ ...rock, t: 'rock', s: 0.1, x }] });
  const c = at((STOCK.hitHalfWidth + STOCK.nearMissWidth) / 2);
  const first = step(createState(c, STOCK), NO_INPUT, STOCK, c);
  expect(first.ev & EV.NEAR).toBeTruthy();
  expect(first.nNear).toBe(1);
  expect(first.points).toBe(STOCK.nearMissScore);
  const next = step(first, NO_INPUT, STOCK, c);
  expect(next.ev & EV.NEAR).toBe(0);
  expect(next.nNear).toBe(1);
  expect(next.points).toBe(first.points);
  const direct = at(0);
  const crash = step(createState(direct, STOCK), NO_INPUT, STOCK, direct);
  expect(crash).toMatchObject({ mode: 'wiped', nNear: 0, points: 0 });
});

it('expires a combo and gives no landing reward for an unfinished flip', () => {
  const c = compileLevel(ALL_LEVELS[0]!, STOCK);
  const st = createState(c, STOCK);
  st.combo = 4;
  st.comboT = 0.5 / STOCK.tickHz;
  const expired = step(st, NO_INPUT, STOCK, c);
  expect(expired.combo).toBe(0);
  expect(expired.ev & EV.COMBO_BREAK).toBeTruthy();
  expired.launch = 'lip';
  expired.flip = 180;
  expect(land(expired, 17, STOCK)).toBe(true);
  expect(expired).toMatchObject({ points: 0, combo: 0, lastTrick: 0, nTricks: 0 });
});
