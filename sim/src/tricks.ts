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
  st.lipSide = 0;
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

/** Flip direction `f` (1 backflip, -1 front flip) is unlocked. */
const flipUsable = (f: number, t: Tuning): boolean => (f > 0 ? TRICKS.flip : TRICKS.front).level <= t.trickLevel;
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

/**
 * One air tick of tricks (sim-spec 9.1), after the vertical step. `S` is the
 * spin command (-1, 0, 1), `F` the flip command (1 backflip, -1 front flip),
 * `G` the grab.
 */
export function airTricks(st: SimState, S: number, F: number, G: boolean, t: Tuning): void {
  const dt = 1 / t.tickHz;
  const sd = S > 0 ? 1 : S < 0 ? -1 : 0;
  const fd = F > 0 ? 1 : F < 0 ? -1 : 0;
  if (st.launch === 'hop') {
    if (sd !== 0) st.spin += sd * t.spinRateDeg * dt;
    return;
  }
  let spinning = false;
  let flipping = false;
  if (fd !== 0 && flipUsable(fd, t)) {
    let m = Math.abs(st.flip);
    const dir = m === 0 ? fd : st.flip > 0 ? 1 : -1;
    if (fd !== dir) {
      // pushed the other way mid-flip: it turns back
      st.flip += fd * t.flipRateDeg * dt;
      flipping = true;
    } else {
      const whole = 360 * Math.floor(m / 360);
      let go = true;
      if (m === whole && m > 0) {
        // a flip is done and the command is still held: the next one starts only if it fits
        const need = (360 - t.landToleranceDeg) / t.flipRateDeg;
        go = st.h + st.vh * need - 0.5 * t.gravity * need * need >= 0;
      }
      if (go) {
        m += t.flipRateDeg * dt;
        if (m >= whole + 360) m = whole + 360;
        st.flip = dir * m;
        flipping = true;
      }
    }
  } else if (sd !== 0 && spinUsable(t)) {
    let m = Math.abs(st.spin);
    const whole = 360 * Math.floor(m / 360);
    let go = true;
    if (m === whole) {
      // at rest on a whole turn: the direction is chosen at 0, then the guard
      if (m === 0) st.spinDir = sd;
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
  }
  if (G && grabOf(t)) st.grabTicks += 1;
  const sq = Math.max(t.squareRateDeg, t.spinRateDeg) * dt;
  if (!spinning) st.spin = squareUp(st.spin, sq);
  if (!flipping) st.flip = squareUp(st.flip, sq);
}

/**
 * The name of a trick (sim-spec 9.1), in a fixed order: spin, flip, grab.
 * `spin` and `flip` are the signed angles (their signs give the direction:
 * spin 1 counter-clockwise from above is Frontside for this regular-foot
 * rider, flip 1 is a Backflip), `turns` and `flips` the whole turns counted.
 */
export function trickName(spin: number, turns: number, flip: number, flips: number, grab: string): string {
  const parts: string[] = [];
  if (turns > 0) parts.push(`${spin > 0 ? 'Frontside' : 'Backside'} ${turns * 360}`);
  const fl = flip < 0 ? TRICKS.front : TRICKS.flip;
  if (flips === 1) parts.push(fl.name);
  else if (flips > 1) parts.push(`${flips}x ${fl.name}`);
  if (grab) parts.push(grab);
  return parts.join(' + ');
}

/**
 * The trick being done right now in a lip, ramp or vent air, for the HUD:
 * the same words the landing will use, with the turn in progress counted
 * in halves (a spin shows 180 as soon as it starts). Empty when nothing is
 * being done or the air is a hop.
 */
export function airName(st: SimState, t: Tuning): string {
  if (st.mode !== 'air' || st.launch === 'hop' || st.launch === '') return '';
  const half = (a: number): number => Math.max(1, Math.floor(Math.abs(a) / 180 + 0.95)) * 180;
  const parts: string[] = [];
  if (Math.abs(st.spin) > 1) parts.push(`${st.spin > 0 ? 'Frontside' : 'Backside'} ${half(st.spin)}`);
  if (Math.abs(st.flip) > 1) {
    const n = Math.max(1, Math.floor(Math.abs(st.flip) / 360 + 0.999999));
    const fl = st.flip < 0 ? TRICKS.front : TRICKS.flip;
    parts.push(n > 1 ? `${n}x ${fl.name}` : fl.name);
  }
  const grab = grabOf(t);
  if (grab && st.grabTicks >= t.grabMinTicks) parts.push(grab.name);
  return parts.join(' + ');
}

/**
 * Landing of sim-spec 9.1 (h <= 0). Scores the trick. Returns true for an
 * unfinished flip: the caller applies the soft hit (8.2) afterwards, so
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
      const fl = st.flip < 0 ? TRICKS.front : TRICKS.flip;
      const grab = grabOf(t);
      const grabbed = grab !== undefined && st.grabTicks >= t.grabMinTicks;
      let pts = turns * TRICKS.spin.score + flips * fl.score +
        (grabbed ? st.grabTicks * dt * t.grabScorePerSec * grab.mult : 0);
      let label = trickName(st.spin, turns, st.flip, flips, grabbed ? grab.name : '');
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
  st.lipSide = 0;
  return unfinished;
}
