// Air tricks drawn with the steering finger, pure (big airs only: lip, ramp,
// vent). Fed the finger's moves and the rider's spin and flip angles; gives
// the sim's `spin` and `flip` commands (handoff/sim-spec.md 2 and 9.1).
//
// - Spin: the path the finger draws is followed by its heading; once it has
//   turned spinStartDeg (with spinMinPx of path) a spin starts, clockwise on
//   the screen = the sim's -1 (Backside), counter-clockwise = 1 (Frontside).
//   Turns wanted = floor((drawn + spinSlackDeg) / 360), at least 1: one
//   circle a 360, two a 720. The command is held until the rider has done
//   that many turns (the sim's guard stops a turn that would not fit), then
//   released; more drawing asks for more.
// - Or flick: a quick sideways flick (spinFlickPx within spinFlickMs) spins
//   that way, right = clockwise; another flick the same way adds a turn.
//   Easier than a circle on a small screen; a circle still works.
// - Flip: the finger pushed flipPx up (front flip, sim -1) or down (backflip,
//   sim 1) from where it was when the air began, mostly vertical, and held
//   there flipHoldMs while the path has not turned (so a circle never flips).
//   The command is held until the turn is finished, and for more turns while
//   the push is held.
// - Air steering: until a trick is recognised the finger keeps steering (its
//   position, as on the water: small moves steer). While a recognised trick
//   is being commanded, `holding` is true and the shell keeps the steer the
//   finger had when the air began.
// Zigzags (sharp direction changes, the way a thumb steers) do not add turn.
// No allocation: a handful of numbers.
import { INPUT_DEFAULTS } from './defaults';

const DEG = 180 / Math.PI;

/** samples kept for the flick (one per frame; 160 ms is 10 frames at 60 Hz) */
const HIST = 16;

export class AirGesture {
  /** pointer id being followed, -1 none */
  id = -1;
  /** the steer the finger had when it was taken (kept while a trick is commanded) */
  steer = 0;
  /** sim commands, read after update() */
  spin = 0;
  flip = 0;

  private ax = 0; private ay = 0; private lx = 0; private ly = 0;
  private heading = NaN;
  private turn = 0;
  private path = 0;
  private beyondSince = -1;
  /** recognised spin: screen direction (1 clockwise) and turns wanted */
  private spinDir = 0;
  private turns = 0;
  /** recognised flip: sim direction and the |flip| angle to reach */
  private flipDir = 0;
  private flipGoal = 0;
  /** the finger's recent positions (ring of HIST samples, one per update) for the sideways flick */
  private ht = new Float64Array(HIST); private hx = new Float64Array(HIST); private hy = new Float64Array(HIST);
  private hn = 0;
  /** a flick has been read; the next one needs the finger to slow down first */
  private flicked = false;

  constructor(private d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS) {}

  /** A trick is recognised and still being commanded. */
  get holding(): boolean {
    return this.spin !== 0 || this.flip !== 0;
  }

  /** Forget everything (landing, a new air, pause). */
  reset(): void {
    this.id = -1;
    this.spin = 0;
    this.flip = 0;
    this.spinDir = 0;
    this.turns = 0;
    this.flipDir = 0;
    this.flipGoal = 0;
    this.restart(0, 0);
  }

  /** Follow finger `id` from (x, y); `steer` is its steer now. Commands already recognised go on. */
  take(id: number, x: number, y: number, steer: number, y0 = y): void {
    this.id = id;
    this.steer = steer;
    this.restart(x, y);
    // `y0`: where the finger was just before the air. A push that began as the rider hit the lip counts from there.
    this.ay = y0;
  }

  /** The followed finger lifted: recognised commands finish, nothing new starts. */
  drop(): void {
    this.id = -1;
    this.beyondSince = -1;
  }

  private flick(t: number): number {
    const d = this.d;
    const i = this.hn % HIST;
    this.ht[i] = t; this.hx[i] = this.lx; this.hy[i] = this.ly;
    this.hn++;
    let k = this.hn - 1;
    while (k > 0 && k > this.hn - HIST && t - this.ht[(k - 1) % HIST]! <= d.spinFlickMs) k--;
    const dx = this.lx - this.hx[k % HIST]!;
    const dy = this.ly - this.hy[k % HIST]!;
    const fast = Math.abs(dx) >= d.spinFlickPx && Math.abs(dx) >= d.flipRatio * Math.abs(dy);
    if (!fast) { if (Math.abs(dx) < d.spinFlickPx / 2) this.flicked = false; return 0; }
    if (this.flicked) return 0;
    this.flicked = true;
    return dx > 0 ? 1 : -1;
  }

  private restart(x: number, y: number): void {
    this.ax = this.lx = x;
    this.ay = this.ly = y;
    this.heading = NaN;
    this.turn = 0;
    this.path = 0;
    this.beyondSince = -1;
    this.hn = 0;
    this.flicked = false;
  }

  move(x: number, y: number): void {
    if (this.id < 0) return;
    const d = this.d;
    const dx = x - this.lx;
    const dy = y - this.ly;
    const len = Math.hypot(dx, dy);
    if (len < d.gestureStepPx) return;
    const h = Math.atan2(dy, dx) * DEG;
    if (!Number.isNaN(this.heading)) {
      let dh = h - this.heading;
      if (dh > 180) dh -= 360;
      else if (dh <= -180) dh += 360;
      if (Math.abs(dh) <= d.spinMaxStepDeg) {
        this.turn += dh;
        this.path += len;
      }
    }
    this.heading = h;
    this.lx = x;
    this.ly = y;
    if (this.flipDir !== 0) return;
    const a = Math.abs(this.turn);
    if (a >= d.spinStartDeg && this.path >= d.spinMinPx) {
      const dir = this.turn > 0 ? 1 : -1;
      if (this.spinDir === 0) this.spinDir = dir;
      if (dir === this.spinDir) this.turns = Math.max(this.turns, Math.max(1, Math.floor((a + d.spinSlackDeg) / 360)));
    }
  }

  /**
   * Once per sample with the time (ms) and the rider's air: `big` is a lip,
   * ramp or vent air; `spinDeg` and `flipDeg` the sim's angles. Sets spin and flip.
   */
  update(t: number, big: boolean, spinDeg: number, flipDeg: number): void {
    this.spin = 0;
    this.flip = 0;
    if (!big) return;
    const d = this.d;
    // flip: a held vertical push, only while no spin was drawn
    if (this.flipDir === 0 && this.spinDir === 0 && this.id >= 0) {
      const dy = this.ly - this.ay;
      const dx = this.lx - this.ax;
      const beyond = Math.abs(dy) >= d.flipPx && Math.abs(dy) >= d.flipRatio * Math.abs(dx) && Math.abs(this.turn) < d.flipMaxTurnDeg;
      if (!beyond) this.beyondSince = -1;
      else if (this.beyondSince < 0) this.beyondSince = t;
      else if (t - this.beyondSince >= d.flipHoldMs) {
        this.flipDir = dy < 0 ? -1 : 1;
        this.flipGoal = 360 * (Math.floor(Math.abs(flipDeg) / 360) + 1);
      }
    }
    if (this.flipDir !== 0) {
      const f = Math.abs(flipDeg);
      if (f >= this.flipGoal && this.stillPushed()) this.flipGoal += 360;
      if (f < this.flipGoal) this.flip = this.flipDir;
      else {
        // the flip is done and the push let go: another trick may follow from here
        this.flipDir = 0;
        this.restart(this.lx, this.ly);
      }
    }
    // a quick sideways flick spins that way (right = clockwise on screen, like a circle drawn from the top);
    // another flick the same way asks for one more turn
    if (this.id >= 0 && this.flipDir === 0) {
      const f = this.flick(t);
      if (f !== 0 && this.spinDir === 0) { this.spinDir = f; this.turns = 1; }
      else if (f !== 0 && f === this.spinDir) this.turns = Math.max(this.turns, Math.ceil(Math.abs(spinDeg) / 360) + 1);
    }
    if (this.spinDir !== 0 && Math.abs(spinDeg) < 360 * this.turns) this.spin = -this.spinDir;
  }

  private stillPushed(): boolean {
    if (this.id < 0) return false;
    const dy = this.ly - this.ay;
    return Math.abs(dy) >= this.d.flipPx && (dy < 0 ? -1 : 1) === this.flipDir;
  }
}
