// The tick (sim-spec sections 5 and 6). ARITHMETIC ONLY: no sin, cos, sqrt or
// pow anywhere step reaches (step.ts, items.ts, tricks.ts, lateral.ts; a test
// greps them). The numbered comments are the tick order the port copies.
import {
  cruiseAt, halfWidth, inTubeAt, lateralStep, noLaunchAt, tubeK, verticalStep, wallFrac,
} from './lateral';
import { closeOut, softHit, touch, type TouchCtx } from './items';
import { airTricks, comboUp, comboMult, land, latePerfect, launch } from './tricks';
import type { Course, Input, SimState, Tuning } from './types';
import { DEFAULT_TUNING, EV } from './types';

const EMPTY: readonly number[] = Object.freeze([]);

export function createState(c: Course, t: Tuning = DEFAULT_TUNING): SimState {
  let seg = 0;
  let s = 0;
  if (t.startDist > 0 && c.segs.length > 0) {
    seg = c.segs.length - 1;
    for (let i = 0; i < c.segs.length; i++) {
      if (c.segs[i]!.s0 >= t.startDist) { seg = i; break; }
    }
    s = c.segs[seg]!.s0;
  }
  let nextItem = 0;
  while (nextItem < c.items.length && c.items[nextItem]!.s < s) nextItem += 1;
  const v = c.segs.length > 0 ? cruiseAt(s, c.segs[seg]!, c, t) : 0;
  return {
    tick: 0, mode: 'ride', cause: '', ev: 0, hits: EMPTY,
    s, v, x: 0, vx: 0, h: 0, vh: 0,
    seg, nextItem, speedLevel: Math.floor(s / t.speedStepDist),
    crouch: false, duckT: 0, duckCd: 0, jumpHeld: false, jumpBuf: 0, charge: 0,
    launch: '', launchTick: 0, launchVy: 0, perfect: false, lipSide: 0, lipArmed: true,
    spin: 0, flip: 0, spinDir: 1, grabTicks: 0,
    points: 0, coins: 0, gems: 0, gemMask: 0,
    combo: 0, comboT: 0, bestCombo: 0,
    lastTrick: 0, lastLabel: '', prevLabel: '',
    shield: t.startShields, foilT: 0, magnetT: 0, doubleT: 0, nitroT: c.endless ? t.headStartTime : 0, invulnT: 0, foamT: 0,
    pushV: 0, pushEnd: 0,
    tubeK: 0, inTube: false, tubeTravel: 0, tubeLoops: 0, tubeOpen: false,
    tubeWarned: -1,
    leapItem: -1, leapTick: 0, leapX1: 0, leapAimed: false,
    revives: 0,
    nAirs: 0, nTricks: 0, nSpins: 0, n720: 0, nFlips: 0, nGrabs: 0, bestTrick: 0,
    nLoops: 0, bestTubeLoops: 0, nTubes: 0, nPerfect: 0, nNear: 0, nSmash: 0,
    nDodge: 0, nDuck: 0, nStumble: 0, nShield: 0, nRamp: 0, nLipL: 0, nLipR: 0,
    airTicks: 0, wallTicks: 0, topSpeed: v,
    nearStreak: 0, nearT: 0, bestNear: 0, nOver: 0,
    coinRun: 0, coinT: 0, nCoinRuns: 0, nMilestone: 0,
  };
}

const idle = (prev: SimState): SimState =>
  prev.ev === 0 && prev.hits.length === 0 ? prev : { ...prev, ev: 0, hits: EMPTY };

export function step(prev: SimState, input: Input, t: Tuning, c: Course): SimState {
  // Before anything: done and wiped states do not move.
  if (prev.mode === 'done') return idle(prev);
  if (prev.mode === 'wiped') {
    if (input.revive && prev.revives < t.reviveMax) return revive(prev, t, c);
    return idle(prev);
  }

  const st: SimState = { ...prev };
  const p0 = prev.points;
  const hits: number[] = [];
  st.tick += 1;
  st.ev = 0;
  st.hits = hits;
  const dt = 1 / t.tickHz;
  const W = halfWidth(t);
  const a = t.floorHalf;
  const segs = c.segs;

  // 6.1 Segment, tube blend, timers
  while (st.s >= segs[st.seg]!.s1 && st.seg + 1 < segs.length) st.seg += 1;
  const sg = segs[st.seg]!;
  const k = tubeK(st.s, sg, t);
  const inTube = inTubeAt(st.s, sg);
  const noLaunch = noLaunchAt(st.s, sg, k, t);
  st.tubeK = k;
  st.inTube = inTube;
  st.foilT = Math.max(0, st.foilT - dt);
  st.magnetT = Math.max(0, st.magnetT - dt);
  st.doubleT = Math.max(0, st.doubleT - dt);
  st.invulnT = Math.max(0, st.invulnT - dt);
  st.foamT = Math.max(0, st.foamT - dt);
  st.duckT = Math.max(0, st.duckT - dt);
  st.duckCd = Math.max(0, st.duckCd - dt);
  if (st.nitroT > 0) {
    st.nitroT = Math.max(0, st.nitroT - dt);
    if (st.nitroT === 0) st.invulnT = Math.max(st.invulnT, t.nitroGrace);
  }
  const push = st.s < st.pushEnd && k === 0 ? st.pushV : 0;

  // 6.2 Input edges
  const steer = Math.max(-1, Math.min(1, input.steer));
  const pressed = input.jump && !prev.jumpHeld;
  st.jumpBuf = pressed ? t.jumpBufferTicks : Math.max(0, st.jumpBuf - 1);
  st.jumpHeld = input.jump;
  if (input.crouch && !prev.crouch && st.mode === 'ride' && st.duckCd === 0) st.duckT = t.duckTime;
  if (!input.crouch && prev.crouch) {
    st.duckT = 0;
    st.duckCd = t.duckRearm;
  }
  // charge: counts while crouch is held riding; kept on the release tick only (a jump on that tick uses it)
  if (input.crouch && st.mode === 'ride') st.charge = Math.min(t.chargeTicksFull, st.charge + 1);
  else if (input.crouch || !prev.crouch) st.charge = 0;
  st.crouch = input.crouch;

  // 6.3 Forward speed
  const steps = Math.floor(st.s / t.speedStepDist);
  const cruise = cruiseAt(st.s, sg, c, t);
  if (steps > st.speedLevel) {
    st.speedLevel = steps;
    st.ev |= EV.SPEEDUP;
  }
  const target = cruise * (st.nitroT > 0 ? t.nitroMul : 1);
  st.v += (target - st.v) * Math.min(1, t.speedRelax * dt);
  st.topSpeed = Math.max(st.topSpeed, st.v);

  // 6.4 Sideways move
  const riding = st.mode === 'ride';
  const dx = lateralStep(st, steer, st.crouch, !riding, k, riding ? push : 0, t, riding ? 0 : st.lipSide);
  if (riding && wallFrac(st.x, t) > 0) st.wallTicks += 1;

  // 6.5 Bounds
  if (st.mode === 'ride') {
    if (inTube) {
      st.tubeTravel += dx;
      if (st.x > W) st.x -= 2 * W;
      else if (st.x <= -W) st.x += 2 * W;
      const n = Math.floor(Math.abs(st.tubeTravel) / (2 * W));
      while (st.tubeLoops < n) {
        st.tubeLoops += 1;
        st.nLoops += 1;
        comboUp(st, t);
        st.points += t.tubeLoopScore * comboMult(st.combo, t);
        st.ev |= EV.LOOP;
        if (st.tubeLoops >= sg.tubeLoops && !st.tubeOpen) {
          st.tubeOpen = true;
          st.ev |= EV.TUBE_OPEN;
        }
      }
      st.bestTubeLoops = Math.max(st.bestTubeLoops, st.tubeLoops);
    } else if (Math.abs(st.x) >= W) {
      const side = st.x < 0 ? -1 : 1;
      st.x = side * W;
      if (!noLaunch && st.vx * side >= t.lipMinSpeed) {
        st.vx = -side * t.lipKick;
        if (st.lipArmed) {
          launch(st, 'lip', t.lipVy, t);
          st.lipSide = side;
          st.lipArmed = false;
          if (side > 0) st.nLipR += 1; else st.nLipL += 1;
        } else {
          // not ridden down the face since the last lip air: a snap off the top, no air
          st.ev |= EV.SNAP;
        }
      } else {
        st.vx = 0;
      }
    } else if (!st.lipArmed && Math.abs(st.x) - t.floorHalf <= t.lipRearmFrac * (W - t.floorHalf)) {
      st.lipArmed = true;
    }
  } else {
    if (st.launch === 'hop' && st.lipArmed && st.tick - st.launchTick <= t.perfectEarlyTicks && Math.abs(st.x) >= W && !noLaunch) {
      const side = st.x < 0 ? -1 : 1;
      if (st.vx * side >= t.lipMinSpeed) {
        st.x = side * W;
        st.vx = -side * t.lipKick;
        launch(st, 'lip', t.lipVy, t, true);
        st.lipSide = side;
        st.lipArmed = false;
        if (side > 0) st.nLipR += 1; else st.nLipL += 1;
      }
    }
    st.x = Math.max(-W, Math.min(W, st.x));
  }

  // 6.6 Vertical
  if (st.mode === 'ride' && st.jumpBuf > 0 && !inTube && !st.crouch) {
    st.jumpBuf = 0;
    const vy = t.jumpVy * (1 + (t.chargeJumpMul - 1) * st.charge / t.chargeTicksFull);
    st.charge = 0;
    launch(st, 'hop', vy, t);
  }
  if (st.mode === 'air') {
    latePerfect(st, pressed, t);
    verticalStep(st, t);
    st.airTicks += 1;
    airTricks(st, input.spin, input.flip, input.grab, t);
    if (st.h <= 0) {
      const unfinished = land(st, W, t);
      if (unfinished && softHit(st, t)) return st;
    }
  }

  // 6.7 Advance
  const sBefore = st.s;
  st.s += st.v * dt;
  // feats (7.3): the close-call streak and the coin run wait this long for the next one
  if (st.nearT > 0) { st.nearT -= dt; if (st.nearT <= 0) { st.nearT = 0; st.nearStreak = 0; } }
  if (st.coinT > 0) { st.coinT -= dt; if (st.coinT <= 0) { st.coinT = 0; st.coinRun = 0; } }
  if (st.mode === 'ride' || st.mode === 'air') {
    const m = Math.floor(st.s / t.distMilestone);
    if (m > st.nMilestone) {
      st.nMilestone = m;
      st.points += t.distMilestoneScore;
      st.ev |= EV.MILESTONE;
    }
  }
  if (st.mode === 'ride' && !inTube && st.combo > 0) {
    st.comboT -= dt;
    if (st.comboT <= 0) {
      st.combo = 0;
      st.comboT = 0;
      st.ev |= EV.COMBO_BREAK;
    }
  }

  // 6.8 Arm a leaping shark
  if (st.leapItem === -1) {
    const reach = a + t.sharkLeapReach;
    for (let i = st.nextItem; i < c.items.length && c.items[i]!.s - st.s <= st.v * t.sharkLeapLead; i++) {
      const it = c.items[i]!;
      if (it.t === 'jetski' && it.leap && !it.sub) {
        st.leapItem = i;
        st.leapTick = st.tick;
        st.leapAimed = Math.abs(st.x) <= reach;
        st.leapX1 = Math.max(-reach, Math.min(reach, st.x));
        st.ev |= EV.LEAP;
        break;
      }
    }
  }

  // 6.9 Items
  const ctx: TouchCtx = { W, scale: sg.scale, inTube, noLaunch };
  while (st.nextItem < c.items.length && c.items[st.nextItem]!.s <= st.s) {
    const idx = st.nextItem;
    if (touch(st, c.items[idx]!, idx, ctx, t)) hits.push(idx);
    st.nextItem += 1;
    if (st.mode === 'wiped') return st;
  }

  // 6.10 Tube events
  const horizon = st.v * t.tubeWarn;
  for (let j = st.seg; j < segs.length && segs[j]!.s0 <= st.s + horizon; j++) {
    const g = segs[j]!;
    if (g.close0 >= 0 && g.close0 > st.s) {
      if (g.close0 - st.s <= horizon && st.tubeWarned !== j) {
        st.tubeWarned = j;
        st.ev |= EV.TUBE_WARN;
      }
      break;
    }
  }
  if (sg.close0 >= 0) {
    if (sBefore < sg.close0 && st.s >= sg.close0) {
      st.tubeTravel = 0;
      st.tubeLoops = 0;
      st.tubeOpen = sg.tubeLoops === 0;
      st.nTubes += 1;
      st.ev |= EV.TUBE_IN;
    }
    if (inTube && st.nitroT > 0 && !st.tubeOpen) {
      st.tubeOpen = true;
      st.ev |= EV.TUBE_OPEN;
    }
    if (sBefore < sg.close1 && st.s >= sg.close1) {
      st.ev |= EV.TUBE_OUT;
      if (!st.tubeOpen && closeOut(st, t)) return st;
      st.tubeOpen = true;
      st.invulnT = Math.max(st.invulnT, t.tubeExitGrace);
    }
  }

  // 6.11 Finish
  if (st.s >= c.length && (st.mode === 'ride' || st.mode === 'air')) {
    st.mode = 'done';
    st.points += t.finishBonus;
    st.ev |= EV.FINISH;
  }

  // 6.12 Double score: points gained on a tick that reaches here count twice while doubleT > 0
  if (st.doubleT > 0 && st.points > p0) st.points += st.points - p0;
  return st;
}

/** Sim-spec 8.3: the recorded revive of a wiped state. */
function revive(prev: SimState, t: Tuning, c: Course): SimState {
  const st: SimState = { ...prev };
  const a = t.floorHalf;
  st.tick += 1;
  st.mode = 'ride';
  st.cause = '';
  st.h = 0;
  st.vh = 0;
  st.vx = 0;
  st.x = Math.max(-a, Math.min(a, st.x));
  st.v = cruiseAt(st.s, c.segs[st.seg]!, c, t) * t.reviveSpeedMul;
  st.invulnT = t.reviveGrace;
  st.foamT = 0;
  st.duckT = 0;
  // a wipeout in the air leaves the air's state behind: the revived rider is riding, with no air
  st.launch = '';
  st.lipSide = 0;
  st.lipArmed = true;
  st.spin = 0;
  st.flip = 0;
  st.grabTicks = 0;
  st.combo = 0;
  st.comboT = 0;
  st.tubeOpen = true;
  st.leapItem = -1;
  st.revives += 1;
  st.ev = EV.REVIVE;
  st.hits = EMPTY;
  return st;
}
