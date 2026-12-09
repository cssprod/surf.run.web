// Scripted players. Used by the sim tests (every level must be finishable)
// and by the handoff generator (golden replays for the Unity parity tests).
import {
  DEFAULT_TUNING as T, NO_INPUT, itemTheta, rng,
  type Course, type Input, type SimState,
} from '../../sim/old/src/index';

export type Bot = (st: SimState) => Input;

export const idle: Bot = () => NO_INPUT;

/** carve up to 100 degrees, drop to 10, repeat */
export const pumper = (): Bot => {
  let up = true;
  return (st) => {
    if (st.theta > 100) up = false;
    if (st.theta < 10) up = true;
    return { ...NO_INPUT, carve: up ? 1 : -1 };
  };
};

/** hold a line at about `th` degrees */
export const hold = (th: number): Bot => (st) => ({ ...NO_INPUT, carve: st.theta < th ? 1 : 0.2 });

/** pump for speed, then go for the lip and do `air` while airborne */
export const jumper = (air: (st: SimState) => Partial<Input>): Bot => {
  const pump = pumper();
  let t = 0;
  return (st) => {
    t++;
    if (st.mode === 'air') return { ...NO_INPUT, ...air(st) };
    return t < 300 ? pump(st) : { ...NO_INPUT, carve: 1 };
  };
};

/** follows coins, steers around hazards (predicting moving ones); no tricks */
export function linerBot(c: Course): Bot {
  const HAZ = ['rock', 'coral', 'kelp', 'ice', 'jetski', 'surfer'];
  return (st) => {
    let target = 60;
    let coinS = Infinity;
    for (let i = st.nextItem; i < c.items.length; i++) {
      const it = c.items[i]!;
      if (it.s - st.s > 22) break;
      if (it.air) continue;
      if ((it.t === 'dollar' || it.t === 'pearl') && it.s < coinS && it.th < 140) { coinS = it.s; target = it.th; }
    }
    const danger: number[] = [];
    for (let i = st.nextItem; i < c.items.length; i++) {
      const it = c.items[i]!;
      if (it.s - st.s > 24) break;
      if (HAZ.includes(it.t)) danger.push(itemTheta(it, st.tick + Math.round(((it.s - st.s) / st.v) * T.tickHz), T));
    }
    const clear = (th: number): number => Math.min(999, ...danger.map((d) => Math.abs(d - th)));
    if (clear(target) < 32) {
      const options = [10, 35, 60, 85, 110, 135].filter((th) => clear(th) >= 32);
      options.sort((x, y) => Math.abs(x - st.theta) - Math.abs(y - st.theta));
      target = options[0] ?? target;
    }
    const d = target - st.theta;
    return { ...NO_INPUT, carve: d > 3 ? 1 : d < -6 ? -1 : 0.25 };
  };
}

/**
 * The liner bot, but every few seconds it heads for the lip and does seeded
 * random air inputs, and it sometimes stalls. Exercises tricks, combos, bad
 * landings, analog carve values and stall.
 */
export function tricksterBot(c: Course, seed: number): Bot {
  const liner = linerBot(c);
  const rand = rng(seed);
  let mood = 0;
  let until = 0;
  let air: Input = NO_INPUT;
  return (st) => {
    if (st.tick >= until && st.mode !== 'air') {
      mood = Math.floor(rand() * 5);
      until = st.tick + 60 + Math.floor(rand() * 180);
      air = {
        carve: rand() < 0.4 ? -1 : 0, stall: false,
        spin: rand() < 0.6 ? (rand() < 0.5 ? 1 : -1) : 0,
        grab: Math.floor(rand() * 4),
      };
    }
    if (st.mode === 'air') {
      const spun = Math.abs(st.spin) >= 350 || (air.spin === 0);
      const flipped = st.flip >= 350 || air.carve === 0;
      return { carve: flipped ? 0 : air.carve, stall: false, spin: spun ? 0 : air.spin, grab: air.grab };
    }
    if (mood === 0) return { ...NO_INPUT, carve: 1 };
    const base = liner(st);
    if (mood === 1) return { ...base, carve: Math.round(base.carve * (0.5 + rand() * 0.5) * 100) / 100 };
    if (mood === 2 && st.gap > 25) return { ...base, stall: true };
    return base;
  };
}
