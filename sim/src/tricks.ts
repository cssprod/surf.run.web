// Launches, air tricks, landing and the combo (sim-spec sections 6.5, 6.6,
// 9.1, 9.2). Called by step every tick. ARITHMETIC ONLY: + - * /, comparisons,
// Math.floor, Math.abs, Math.min, Math.max and % (a test greps this file).
import { EV, TRICKS, type Launch, type SimState, type Tuning } from './types';

/** `n <= 0 ? 1 : min(comboMax, 1 + comboStep * (n - 1))` */
export function comboMult(n: number, t: Tuning): number {
  return n <= 0 ? 1 : Math.min(t.comboMax, 1 + t.comboStep * (n - 1));
}

/** "Refresh the combo timer" (sim-spec 9.2): only while a combo is running. */
export function refreshCombo(st: SimState, t: Tuning): void {
  if (st.combo > 0) st.comboT = t.comboTime;
}

/** A combo step: landed trick, tube loop, shark dodge (sim-spec 9.2). */
export function comboUp(st: SimState, t: Tuning): void {
  st.combo += 1;
  st.comboT = t.comboTime;
  st.bestCombo = Math.max(st.bestCombo, st.combo);
}

/** Perfect-launch bonus and counters, shared by `launch` and the late perfect of 6.6. */
function perfectBonus(st: SimState, t: Tuning): void {
  st.points += t.perfectBonus * comboMult(st.combo, t);
  refreshCombo(st, t);
  st.nPerfect += 1;
  st.jumpBuf = 0;
  st.ev |= EV.PERFECT;
}

/** `launch(kind, vy)` of sim-spec 6.5. `forced` makes a lip, ramp or vent launch perfect (a hop turned launch). */
export function launch(st: SimState, kind: Exclude<Launch, ''>, vy: number, t: Tuning, forced = false): void {
  st.mode = 'air';
  st.launch = kind;
  st.launchTick = st.tick;
  st.launchVy = vy;
  st.vh = vy;
  st.spin = 0;
  st.flip = 0;
  st.grabTicks = 0;
  st.duckT = 0;
  st.nAirs += 1;
  st.ev |= EV.LAUNCH;
  if (kind === 'hop') {
    st.perfect = false;
    return;
  }
  if (st.jumpBuf > 0 || forced) {
    st.perfect = true;
    st.vh = vy * t.perfectMul;
    perfectBonus(st, t);
  } else {
    st.perfect = false;
  }
}

/** 6.6 step 1: a press within perfectLateTicks after a big launch still makes it perfect. */
export function latePerfect(st: SimState, pressed: boolean, t: Tuning): void {
  if (!pressed || st.perfect) return;
  if (st.launch !== 'lip' && st.launch !== 'ramp' && st.launch !== 'vent') return;
  if (st.tick - st.launchTick <= t.perfectLateTicks && st.tick > st.launchTick) {
    st.perfect = true;
    st.vh += (t.perfectMul - 1) * st.launchVy;
    perfectBonus(st, t);
  }
}

const flipUsable = (t: Tuning): boolean => TRICKS.flip.level <= t.trickLevel;
const spinUsable = (t: Tuning): boolean => TRICKS.spin.level <= t.trickLevel;
/** The equipped grab (1-based `grabIndex`) if it is unlocked, else undefined. */
function grabOf(t: Tuning): { name: string; mult: number } | undefined {
  const g = TRICKS.grabs[t.grabIndex - 1];
  return g && g.level <= t.trickLevel ? g : undefined;
}

/** Moves `angle` toward the nearest whole turn by at most `step`, stopping exactly on it. */
function squareUp(angle: number, step: number): number {
  const target = 360 * Math.floor(angle / 360 + 0.5);
  if (angle < target) return Math.min(target, angle + step);
  if (angle > target) return Math.max(target, angle - step);
  return angle;
}

/** `min(|d| % 360, 360 - |d| % 360)` */
export function offUpright(d: number): number {
  const r = Math.abs(d) % 360;
  return Math.min(r, 360 - r);
}

/** One air tick of tricks (sim-spec 9.1), after the vertical step. */
export function airTricks(st: SimState, J: boolean, C: boolean, steer: number, t: Tuning): void {
  const dt = 1 / t.tickHz;
  if (st.launch === 'hop') {
    if (J) st.spin += st.spinDir * t.spinRateDeg * dt;
    return;
  }
  let spinning = false;
  let flipping = false;
  if (J && C && flipUsable(t)) {
    st.flip += t.flipRateDeg * dt;
    flipping = true;
  } else if (J && spinUsable(t)) {
    let m = Math.abs(st.spin);
    const whole = 360 * Math.floor(m / 360);
    let go = true;
    if (m === whole) {
      // at rest on a whole turn: choose the direction at 0, then the guard
      if (m === 0) st.spinDir = steer < 0 ? -1 : steer > 0 ? 1 : st.spinDir;
      const tol = t.landToleranceDeg;
      const need = (360 - tol) / t.spinRateDeg;
      go = st.h + st.vh * need - 0.5 * t.gravity * need * need >= 0;
    }
    if (go) {
      m += t.spinRateDeg * dt;
      if (m >= whole + 360) m = whole + 360;
      st.spin = st.spinDir * m;
      spinning = true;
    }
  } else if (C && grabOf(t)) {
    st.grabTicks += 1;
  }
  const sq = Math.max(t.squareRateDeg, t.spinRateDeg) * dt;
  if (!spinning) st.spin = squareUp(st.spin, sq);
  if (!flipping) st.flip = squareUp(st.flip, sq);
}

/**
 * Landing of sim-spec 9.1 (h <= 0). Scores the trick. Returns true for an
 * unfinished backflip: the caller applies the soft hit (8.2) afterwards, so
 * a foam wipeout ends the tick with the air state already cleared.
 */
export function land(st: SimState, W: number, t: Tuning): boolean {
  const dt = 1 / t.tickHz;
  st.h = 0;
  st.vh = 0;
  st.mode = 'ride';
  const lim = W - t.lipLandMargin;
  st.x = Math.max(-lim, Math.min(lim, st.x));
  st.ev |= EV.LAND;
  let unfinished = false;
  if (st.launch !== 'hop') {
    const tol = t.landToleranceDeg;
    if (offUpright(st.flip) > tol) {
      unfinished = true;
      st.lastTrick = 0;
      st.lastLabel = '';
    } else {
      const turns = Math.floor((Math.abs(st.spin) + tol) / 360);
      const flips = Math.floor(Math.abs(st.flip) / 360 + 0.5);
      const grab = grabOf(t);
      const grabbed = grab !== undefined && st.grabTicks >= t.grabMinTicks;
      let pts = turns * TRICKS.spin.score + flips * TRICKS.flip.score +
        (grabbed ? st.grabTicks * dt * t.grabScorePerSec * grab.mult : 0);
      const parts: string[] = [];
      if (turns > 0) parts.push(`${turns * 360} Spin`);
      if (flips === 1) parts.push(TRICKS.flip.name);
      else if (flips > 1) parts.push(`${flips}x ${TRICKS.flip.name}`);
      if (grabbed) parts.push(grab.name);
      let label = parts.join(' + ');
      if (pts > 0) {
        if (Math.max(offUpright(st.spin), offUpright(st.flip)) <= t.cleanLandDeg) {
          pts += t.cleanBonus;
          label = `Clean ${label}`;
        }
        if (label === st.prevLabel) pts *= t.staleMul;
        comboUp(st, t);
        pts *= comboMult(st.combo, t);
        st.points += pts;
        st.nTricks += 1;
        st.nSpins += turns;
        if (turns >= 2) st.n720 += 1;
        st.nFlips += flips;
        if (grabbed) st.nGrabs += 1;
        st.bestTrick = Math.max(st.bestTrick, pts);
        st.prevLabel = label;
      }
      st.lastTrick = pts;
      st.lastLabel = label;
    }
  }
  st.spin = 0;
  st.flip = 0;
  st.grabTicks = 0;
  st.launch = '';
  return unfinished;
}
