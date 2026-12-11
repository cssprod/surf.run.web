// "Sticks" touch scheme, pure (the default; Settings > Steering > Sticks). Two
// thumbs and no buttons on screen, the way skate.run.web plays (itself after
// the flick-it sticks of console skate games):
//
// - Steer stick, the half of the screen away from the Controls side: a
//   floating stick. Where the thumb lands is the centre; sideways drag steers
//   (full at stickSteerPx / sensitivity), pulling past full lock drags the
//   centre along. Held in the centre it steers 0, so the shell's hold-line
//   assist keeps the line. Inside a tube any push is a full push.
// - Trick stick, the Controls side (left by default, like the power pad):
//   * on the water, touch = crouch (the sim charges the jump; ducks sharks);
//     lift = jump with the charge; a flick up while held jumps at once. Pulled
//     down and lifted there: stand up, no jump (a duck that lets go cleanly).
//   * in a big air (lip, ramp, vent), drag from where the thumb is when the air
//     begins (or lands): sideways = spin that way, up = front flip, down =
//     backflip. A trick once picked is held until its turn is done; still held
//     that way after a turn asks for one more (the sim's guard stops a turn that
//     would not fit). Back to the centre and out again: another one. Held still
//     = grab. A second finger anywhere in a big air grabs too.
//   * a thumb still down when the rider lands does nothing until it lifts (no
//     surprise jump after a landing).
// Output is read once per tick by Controls.sample(). No allocation per event.
import { INPUT_DEFAULTS, clamp } from './defaults';

type D = typeof INPUT_DEFAULTS;

export type StickRole = 'steer' | 'trick';
type TState = 'load' | 'down' | 'popped' | 'air' | 'spent';

interface Thumb {
  id: number;
  role: StickRole;
  x0: number; y0: number; x: number; y: number;
  /** the time the trick stick last came back to its centre (ms), for the held-still grab */
  still: number;
  st: TState;
}

export interface StickOut {
  /** steer from the steer stick; null while no steer thumb is down */
  steer: number | null;
  crouch: boolean;
  jump: boolean;
  /** sim commands in a big air */
  spin: number;
  flip: number;
  grab: boolean;
}

/** 1 right, -1 left, 2 up, -2 down, 0 inside the dead zone; the dominant axis wins. */
export function stickDir(dx: number, dy: number, dead: number): number {
  if (dx * dx + dy * dy < dead * dead) return 0;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? 1 : -1;
  return dy < 0 ? 2 : -2;
}

export class Sticks {
  /** the screen side the trick stick is on */
  trickSide: 'left' | 'right' = 'left';
  readonly out: StickOut = { steer: null, crouch: false, jump: false, spin: 0, flip: 0, grab: false };

  private thumbs: Thumb[] = [];
  private spare: Thumb[] = [];
  /** a lifted trick thumb jumps on the next tick */
  private popQ = false;
  /** the trick latched in this air: kind and direction, and the angle to reach */
  private spinDir = 0; private spinGoal = 0;
  private flipDir = 0; private flipGoal = 0;
  /** the stick must come back to its centre before the next pick */
  private picked = false;
  private wasBig = false;

  constructor(private d: D = INPUT_DEFAULTS) {}

  /** A touch began at (x, y); `mid` is the screen's middle. Returns its role. */
  down(id: number, x: number, y: number, mid: number, now: number, big: boolean): StickRole {
    this.up(id, now, false);
    const left = x < mid;
    const trickSide = left === (this.trickSide === 'left');
    // on the water a second thumb on a side already in use takes the free role (two thumbs are steer + trick);
    // in a big air any extra finger is on the trick side's team: it grabs
    let role: StickRole = trickSide ? 'trick' : 'steer';
    if (big) { if (role === 'steer' && this.find('steer')) role = 'trick'; }
    else if (this.find(role) && !this.find(role === 'trick' ? 'steer' : 'trick')) role = role === 'trick' ? 'steer' : 'trick';
    const t = this.spare.pop() ?? { id, role, x0: x, y0: y, x, y, still: now, st: 'load' as TState };
    t.id = id; t.role = role; t.x0 = t.x = x; t.y0 = t.y = y; t.still = now;
    t.st = role === 'trick' ? (big ? 'air' : 'load') : 'load';
    this.thumbs.push(t);
    return role;
  }

  move(id: number, x: number, y: number): void {
    const t = this.get(id);
    if (!t) return;
    t.x = x;
    t.y = y;
    if (t.role === 'steer') {
      // floating centre: pulling past full lock drags the centre along
      const lim = this.d.stickSteerPx + this.d.stickDeadPx;
      if (t.x - t.x0 > lim) t.x0 = t.x - lim;
      else if (t.x0 - t.x > lim) t.x0 = t.x + lim;
    }
  }

  /** A touch lifted (`pop` false for a cancel: no jump). */
  up(id: number, _now: number, pop = true): void {
    const i = this.thumbs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const t = this.thumbs[i]!;
    this.thumbs.splice(i, 1);
    this.spare.push(t);
    if (!pop || t.role !== 'trick' || t.st !== 'load') return;
    // pulled down and lifted there: stand up without a jump
    if (stickDir(t.x - t.x0, t.y - t.y0, this.d.stickDeadPx) === -2) return;
    this.popQ = true;
  }

  /** Forget every thumb and latch (pause, blur, a new run). */
  reset(): void {
    for (const t of this.thumbs) this.spare.push(t);
    this.thumbs.length = 0;
    this.popQ = false;
    this.spinDir = this.flipDir = 0;
    this.picked = false;
    this.wasBig = false;
    const o = this.out;
    o.steer = null; o.crouch = o.jump = o.grab = false; o.spin = o.flip = 0;
  }

  /** Any thumb down. */
  get active(): boolean { return this.thumbs.length > 0; }

  /** Thumbs for the HUD rings: role, centre and position. */
  view(): readonly Readonly<Thumb>[] { return this.thumbs; }

  /**
   * One tick: `air` the rider is in the air, `big` a lip, ramp or vent air,
   * `spinDeg` / `flipDeg` the sim's angles, `inTube` the rider is in a tube.
   */
  update(now: number, air: boolean, big: boolean, spinDeg: number, flipDeg: number, sensitivity: number, inTube: boolean): StickOut {
    const d = this.d;
    const o = this.out;
    o.steer = null; o.crouch = false; o.jump = false; o.spin = 0; o.flip = 0; o.grab = false;

    // a big air begins: trick thumbs already down start from where they are; it ends: they are spent
    if (big && !this.wasBig) {
      for (const t of this.thumbs) if (t.role === 'trick' && t.st !== 'air') { t.st = 'air'; t.x0 = t.x; t.y0 = t.y; t.still = now; }
      this.picked = false;
    } else if (!big && this.wasBig) {
      for (const t of this.thumbs) if (t.role === 'trick') t.st = 'spent';
      this.spinDir = this.flipDir = 0;
      this.picked = false;
    }
    this.wasBig = big;
    if (!air) { this.spinDir = this.flipDir = 0; }

    let trick: Thumb | null = null;
    let tricks = 0;
    for (const t of this.thumbs) {
      if (t.role === 'steer') {
        if (o.steer !== null) continue;
        const dx = t.x - t.x0;
        const a = Math.abs(dx);
        if (a <= d.stickDeadPx) { o.steer = 0; continue; }
        const full = d.stickSteerPx / clamp(sensitivity, 0.1, 10);
        o.steer = inTube ? Math.sign(dx) : Math.sign(dx) * Math.min(1, d.touchMin + (1 - d.touchMin) * (a - d.stickDeadPx) / full);
        continue;
      }
      tricks++;
      if (!trick) trick = t;
    }

    if (trick && !big) {
      const t = trick;
      if (t.st === 'air') t.st = 'spent';
      if (t.st === 'load') {
        o.crouch = true;
        // a flick up while held: jump now (crouch let go on the same tick, so the sim uses the charge)
        if (t.y0 - t.y >= d.stickFlickPx && t.y0 - t.y >= 1.5 * Math.abs(t.x - t.x0)) { t.st = 'popped'; o.crouch = false; o.jump = true; }
      }
    }
    if (this.popQ) {
      this.popQ = false;
      if (!air) { o.jump = true; o.crouch = false; }
    }

    if (big) {
      // a second finger on the trick side, or two on the screen besides the steer thumb: grab
      if (tricks > 1) o.grab = true;
      if (trick && trick.st === 'air') {
        const t = trick;
        const dir = stickDir(t.x - t.x0, t.y - t.y0, d.stickDeadPx);
        if (dir === 0) {
          this.picked = false;
          if (this.spinDir === 0 && this.flipDir === 0 && now - t.still >= d.stickGrabMs) o.grab = true;
        } else {
          t.still = now;
          if (!this.picked && this.spinDir === 0 && this.flipDir === 0) {
            this.picked = true;
            // sideways spins (right = clockwise on screen = the sim's -1), up front flip (-1), down backflip (1)
            if (dir === 1 || dir === -1) { this.spinDir = -dir; this.spinGoal = 360 * (Math.floor(Math.abs(spinDeg) / 360) + 1); }
            else { this.flipDir = dir === 2 ? -1 : 1; this.flipGoal = 360 * (Math.floor(Math.abs(flipDeg) / 360) + 1); }
          }
        }
        // held the same way once the turn is done: one more
        const holdSpin = this.spinDir !== 0 && dir === -this.spinDir;
        const holdFlip = this.flipDir !== 0 && dir === (this.flipDir < 0 ? 2 : -2);
        if (this.spinDir !== 0 && Math.abs(spinDeg) >= this.spinGoal && holdSpin) this.spinGoal += 360;
        if (this.flipDir !== 0 && Math.abs(flipDeg) >= this.flipGoal && holdFlip) this.flipGoal += 360;
      }
      if (this.spinDir !== 0) {
        if (Math.abs(spinDeg) < this.spinGoal) o.spin = this.spinDir;
        else this.spinDir = 0;
      }
      if (this.flipDir !== 0) {
        if (Math.abs(flipDeg) < this.flipGoal) o.flip = this.flipDir;
        else this.flipDir = 0;
      }
    }
    return o;
  }

  private find(role: StickRole): Thumb | undefined {
    return this.thumbs.find((t) => t.role === role);
  }

  private get(id: number): Thumb | undefined {
    for (const t of this.thumbs) if (t.id === id) return t;
    return undefined;
  }
}
