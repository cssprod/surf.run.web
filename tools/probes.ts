// Rule probes for the golden replays (handoff/sim-spec.md section 15): small
// format-2 levels and scripted players, each showing one rule on its own.
// `npm run handoff` writes the levels to handoff/levels/probes/ and the runs to
// handoff/replays/probe-*.json; sim/test/golden.test.ts rebuilds the courses
// from this file. Scripts are pure functions of the state (no clock, no
// random), so a run is the same every time.
import {
  BOARDS, DEFAULT_TUNING, EV, NO_INPUT, applyLoadout, holdSteer, itemX,
  type Course, type Input, type LevelData, type SimState, type Tuning,
} from '../sim/src/index';
import type { Bot } from './bots';

const level = (id: string, chunks: LevelData['chunks']): LevelData => ({
  format: 2, id, name: id, sky: '#87ceeb', water: '#1e90c8', chunks,
});

/** The probe levels, by id. One chunk of 200 authored metres unless stated. */
export const PROBE_LEVELS: LevelData[] = [
  level('probe-tube', [{ id: 'tube', length: 200, closeOut: [40, 160], tubeLoops: 1, items: [{ t: 'nitro', s: 42, x: 0, air: true }] }]),
  level('probe-wax-rock', [{ id: 'rock', length: 200, items: [{ t: 'wax', s: 20, x: 0 }, { t: 'rock', s: 60, x: 0 }] }]),
  level('probe-wax-tube', [{ id: 'tube', length: 200, closeOut: [40, 160], tubeLoops: 1, items: [{ t: 'wax', s: 20, x: 0 }] }]),
  level('probe-foil', [{ id: 'foil', length: 200, items: [{ t: 'foil', s: 20, x: 0 }, { t: 'rock', s: 50, x: 0 }] }]),
  level('probe-foam', [{ id: 'kelp', length: 200, items: [{ t: 'kelp', s: 20, x: 0 }, { t: 'jelly', s: 40, x: 0 }] }]),
  level('probe-revive', [{ id: 'rock', length: 200, items: [{ t: 'rock', s: 20, x: 0 }, { t: 'dollar', s: 60, x: 0 }] }]),
  level('probe-ramp', [{ id: 'ramp', length: 200, items: [{ t: 'ramp', s: 30, x: 0 }, { t: 'ramp', s: 80, x: 0 }] }]),
  level('probe-shark', [{ id: 'leap', length: 200, items: [{ t: 'jetski', s: 120, x: 0, leap: true }] }]),
  level('probe-shark-wall', [{ id: 'leap', length: 200, items: [{ t: 'jetski', s: 120, x: 0.5, leap: true }] }]),
  level('probe-smash', [{
    id: 'rocket', length: 200, items: [
      { t: 'nitro', s: 10, x: 0 }, { t: 'rock', s: 20, x: 0 }, { t: 'coral', s: 30, x: 0 },
      { t: 'kelp', s: 40, x: 0 }, { t: 'ice', s: 50, x: 0.1 },
    ],
  }]),
];

const byId = new Map(PROBE_LEVELS.map((L) => [L.id, L]));
export const probeLevel = (id: string): LevelData | undefined => byId.get(id);

const inp = (o: Partial<Input>): Input => ({ ...NO_INPUT, ...o });
const has = (st: SimState, bit: number): boolean => (st.ev & bit) !== 0;

export interface Probe {
  name: string;
  about: string;
  level: string;
  tuning: Tuning;
  bot: (c: Course, t: Tuning) => Bot;
  /** what the run must show, checked when the package is generated */
  check: (states: SimState[]) => string;
}

const T = DEFAULT_TUNING;
/** first item index of type `tt` */
const first = (c: Course, tt: string): number => c.items.findIndex((it) => it.t === tt);
const any = (states: SimState[], bit: number): boolean => states.some((s) => has(s, bit));
const end = (states: SimState[]): SimState => states[states.length - 1]!;
const want = (ok: boolean, msg: string): string => (ok ? '' : msg);

export const PROBES: Probe[] = [
  {
    name: 'probe-tube-loop', level: 'probe-tube', tuning: T,
    about: 'Full steer right inside a tube that needs one loop: LOOP, TUBE_OPEN, no close-out, finish.',
    bot: () => (st) => inp({ steer: st.inTube ? 1 : 0 }),
    check: (ss) => want(end(ss).mode === 'done' && end(ss).nLoops >= 1 && any(ss, EV.TUBE_OPEN), 'no loop or no finish'),
  },
  {
    name: 'probe-closeout', level: 'probe-tube', tuning: T,
    about: 'No input through a tube that needs one loop: close-out wipe at the exit.',
    bot: () => () => NO_INPUT,
    check: (ss) => want(end(ss).mode === 'wiped' && end(ss).cause === 'closeout', 'no close-out'),
  },
  {
    name: 'probe-rocket-air', level: 'probe-tube', tuning: T,
    about: 'Hop at the mouth and take the rocket in the air inside the tube: the tube opens in the air, no loop needed.',
    bot: (c) => {
      const close0 = c.segs[0]!.close0;
      return (st) => inp({ jump: close0 - st.s < 8 && close0 - st.s > 0 });
    },
    check: (ss) => {
      const open = ss.find((s) => has(s, EV.TUBE_OPEN));
      return want(!!open && open.mode === 'air' && open.inTube && end(ss).mode === 'done' && end(ss).nLoops === 0, 'tube not opened in the air');
    },
  },
  {
    name: 'probe-shield-hit', level: 'probe-wax-rock', tuning: T,
    about: 'No input: a wax shield, then a rock: the shield pops (SHIELD, hitGrace) and the run finishes.',
    bot: () => () => NO_INPUT,
    check: (ss) => want(ss.filter((s) => has(s, EV.SHIELD)).length === 1 && end(ss).mode === 'done' && end(ss).nShield === 1, 'expected a rock absorbed by a shield'),
  },
  {
    name: 'probe-closeout-shield', level: 'probe-wax-tube', tuning: T,
    about: 'No input: a wax shield, then a tube that needs a loop: the shield absorbs the close-out at the exit and the run finishes.',
    bot: () => () => NO_INPUT,
    check: (ss) => want(ss.some((s) => has(s, EV.SHIELD) && has(s, EV.TUBE_OUT)) && end(ss).mode === 'done', 'close-out not absorbed'),
  },
  {
    name: 'probe-foil', level: 'probe-foil', tuning: T,
    about: 'No input: a hydrofoil lifts the rider off the water (foilT) for foilTime, so the rock on his line passes under him and the run finishes.',
    bot: () => () => NO_INPUT,
    check: (ss) => want(ss.some((s) => s.foilT > 0) && end(ss).mode === 'done' && end(ss).nStumble === 0, 'expected a rock passed on the foil'),
  },
  {
    name: 'probe-foam', level: 'probe-foam', tuning: T,
    about: 'No input: a crate (kelp) is a stumble and the foam chases; a jellyfish within foamChase is a second soft hit: foam wipe.',
    bot: () => () => NO_INPUT,
    check: (ss) => want(end(ss).mode === 'wiped' && end(ss).cause === 'foam' && end(ss).nStumble === 1, 'no foam wipe'),
  },
  {
    name: 'probe-revive', level: 'probe-revive', tuning: T,
    about: 'Wipe on a rock, revive (a recorded input) and finish.',
    bot: () => (st) => inp({ revive: st.mode === 'wiped' }),
    check: (ss) => want(end(ss).mode === 'done' && end(ss).revives === 1 && any(ss, EV.REVIVE), 'no revive'),
  },
  {
    name: 'probe-perfect-ramp', level: 'probe-ramp', tuning: T,
    about: 'A hop just before a ramp: the forced perfect launch (x perfectMul, perfectBonus).',
    bot: (c) => {
      const r = c.items[first(c, 'ramp')]!.s;
      return (st) => inp({ jump: r - st.s < 6 && r - st.s > 4 });
    },
    check: (ss) => want(ss.some((s) => has(s, EV.PERFECT) && s.launch === 'ramp') && end(ss).mode === 'done', 'no perfect ramp'),
  },
  {
    name: 'probe-spin-held', level: 'probe-ramp', tuning: T,
    about: 'JUMP pressed just before the first ramp (a forced perfect) and the spin command (-1, clockwise) held in every air from then on: each ramp air lands clean on a whole Frontside turn (as many as fit: a 720 on this ramp), no stumble (the spin guard).',
    bot: (c) => {
      const r = c.items[first(c, 'ramp')]!.s;
      return (st) => inp({ jump: r - st.s < 6 && r - st.s > 0, spin: st.mode === 'air' && st.s > r - 6 ? -1 : 0 });
    },
    check: (ss) => {
      const l = ss.find((s) => has(s, EV.LAND));
      return want(!!l && /^Clean Frontside (360|720|1080)$/.test(l.lastLabel) && !has(l, EV.STUMBLE) && end(ss).nStumble === 0, `first landing ${l?.lastLabel}`);
    },
  },
  {
    name: 'probe-shark-duck', level: 'probe-shark', tuning: T,
    about: 'A leaping shark aimed at the rider; CROUCH pressed as it comes: dodge and a counted duck.',
    bot: (c) => {
      const i = first(c, 'jetski');
      return (st) => inp({ crouch: st.leapItem >= 0 && c.items[i]!.s - st.s < 20 });
    },
    check: (ss) => want(any(ss, EV.LEAP) && end(ss).nDodge === 1 && end(ss).nDuck === 1 && end(ss).mode === 'done', 'no duck'),
  },
  {
    name: 'probe-shark-unaimed', level: 'probe-shark-wall', tuning: T,
    about: 'Riding high on the right wall when a leaping shark arms: not aimed, it does nothing (no hit, no points).',
    bot: () => (st) => inp({ steer: st.x < 15.5 ? 1 : holdSteer(st.x, 0, T) }),
    check: (ss) => {
      const arm = ss.find((s) => has(s, EV.LEAP));
      return want(!!arm && !arm.leapAimed && end(ss).mode === 'done' && end(ss).nDodge === 0 && !any(ss, EV.DODGE), 'shark not unaimed');
    },
  },
  {
    name: 'probe-rocket-smash', level: 'probe-smash', tuning: T,
    about: 'Take a rocket and steer into a rock, a buoy (coral), a crate (kelp) and an ice block: all four smashed.',
    bot: (c) => (st) => {
      // steer at the next hazard where it will be when reached
      const i = c.items.findIndex((it, k) => k >= st.nextItem && it.t !== 'nitro');
      if (i < 0) return NO_INPUT;
      const it = c.items[i]!;
      const ticks = Math.max(1, Math.floor((it.s - st.s) / st.v * T.tickHz));
      const x = itemX(it, st.tick + ticks, T);
      return inp({ steer: Math.max(-1, Math.min(1, (x - st.x) * 0.5)) });
    },
    check: (ss) => want(end(ss).nSmash === 4 && end(ss).mode === 'done', `smashed ${end(ss).nSmash} of 4`),
  },
];

/** Head Start (sim-spec 5 and 12): the loadout the shell passes in Endless with the upgrade owned and switched on. */
export const HEAD_START_TUNING: Tuning = applyLoadout(DEFAULT_TUNING, BOARDS[0]!, { 'up.headstart': 1 }, 1, 1);
