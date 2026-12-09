// Hold-line assist and crouch toggle, pure (docs/ART_DIRECTION.md "Controls",
// handoff/sim-spec.md 6.4). On/off steering (keyboard, d-pad, touch with
// analog off) cannot hold a high line: full steer climbs, none slides down.
// With the assist, letting go of the steering while riding on a wall keeps the
// rider on that line by sending the sim's `holdSteer` for the spot; steering
// toward the floor comes down, steering outward climbs. Off inside a tube
// (k = 1), where the on/off source gives full steer and nothing when let go.
// The sim sees only steer values on the 0.05 grid, so replays are unaffected.
import { holdSteer } from '@sim/lateral';
import type { Mode, Tuning } from '@sim/types';
import { INPUT_DEFAULTS } from './defaults';

export class HoldAssist {
  /** the line (x, reference metres) to keep, NaN when none */
  line = NaN;
  private wasHeld = false;
  private coasting = false;
  private prevX = 0;

  reset(): void {
    this.line = NaN;
    this.wasHeld = false;
    this.coasting = false;
  }

  /**
   * The steer to send for an on/off source: `dir` (-1, 0, 1) while held; on
   * release, the hold-line steer while the latched line lasts; otherwise 0.
   */
  update(
    dir: number, mode: Mode, x: number, k: number, t: Tuning, enabled = true,
    band = INPUT_DEFAULTS.holdBand, coast = INPUT_DEFAULTS.holdCoast,
  ): number {
    if (dir !== 0) {
      this.line = NaN;
      this.wasHeld = true;
      return dir;
    }
    const released = this.wasHeld;
    this.wasHeld = false;
    if (!enabled || mode !== 'ride' || k >= 1) {
      this.line = NaN;
      return 0;
    }
    if (released && Math.abs(x) > t.floorHalf) {
      this.line = x;
      this.coasting = true;
    } else if (this.coasting && !Number.isNaN(this.line)) {
      // the rider carries its sideways speed for a moment after the release:
      // the line is where that coast ends, not where the key came up
      if (Math.abs(x - this.prevX) * t.tickHz > coast) this.line = x;
      else this.coasting = false;
    }
    this.prevX = x;
    if (Number.isNaN(this.line)) return 0;
    if (Math.abs(x) <= t.floorHalf || (x < 0) !== (this.line < 0)) {
      this.line = NaN;
      return 0;
    }
    let s = holdSteer(x, k, t);
    // holdSteer is rounded up (it creeps outward); above the line, ease one step
    if (Math.abs(x) > Math.abs(this.line) + band && Math.abs(s) >= 0.05) s -= (s < 0 ? -0.05 : 0.05);
    return Math.round(s * 20) / 20 || 0;
  }
}

/**
 * Crouch as a hold (default) or, as an accessibility option, a tap-on tap-off
 * toggle: each press flips it. The toggle is cleared when the run ends or the
 * rider wipes out.
 */
export class CrouchLatch {
  on = false;
  private prev = false;

  reset(): void {
    this.on = false;
    this.prev = false;
  }

  update(raw: boolean, toggle: boolean, mode: Mode): boolean {
    const pressed = raw && !this.prev;
    this.prev = raw;
    if (!toggle) {
      this.on = false;
      return raw;
    }
    if (mode === 'wiped' || mode === 'done') {
      this.on = false;
      return false;
    }
    if (pressed) this.on = !this.on;
    return this.on;
  }
}
