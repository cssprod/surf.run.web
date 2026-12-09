// Tilt steering, pure (the DeviceOrientation listener and the permission call
// live in index.ts). Gamma in portrait, beta in landscape with the sign from
// the screen angle; neutral pose from calibrate(); dead zone, full-steer angle,
// smoothing, invert. Falls back when no reading arrives within tiltTimeoutMs,
// reports 'lost' when readings stop for tiltStaleMs while active.
import { INPUT_DEFAULTS, clamp } from './defaults';

export type TiltStatus = 'off' | 'needs-permission' | 'waiting' | 'active' | 'lost' | 'fallback';
export type TiltReason = 'denied' | 'unsupported' | 'no-reading' | 'stopped';

/** Wrap degrees into [-180, 180). */
export function wrapDeg(a: number): number {
  return ((((a + 180) % 360) + 360) % 360) - 180;
}

/**
 * The roll of the screen in degrees, + = the right edge of the screen dips
 * (steer right), from orientation deltas `db` (beta) and `dg` (gamma) and the
 * screen angle (screen.orientation.angle or window.orientation: 0, 90, 180,
 * 270 or -90).
 *   0: portrait, gamma.  180: upside-down portrait, -gamma.
 *   90: landscape, top of the device to the left, beta.  270 / -90: -beta.
 */
export function screenRoll(db: number, dg: number, angle: number): number {
  const a = ((Math.round(angle / 90) % 4) + 4) % 4;
  if (a === 1) return db;
  if (a === 3) return -db;
  if (a === 2) return -dg;
  return dg;
}

/** Steer in [-1, 1] from a roll in degrees: 0 inside the dead zone, linear to full. */
export function tiltSteer(roll: number, deadDeg: number, fullDeg: number, invert: boolean): number {
  const a = Math.abs(roll);
  if (a <= deadDeg) return 0;
  const v = Math.min(1, (a - deadDeg) / Math.max(1e-6, fullDeg - deadDeg));
  const s = roll < 0 ? -v : v;
  return invert ? -s : s;
}

/** Full-steer angle for a sensitivity: tiltFullDeg / sensitivity, kept within the settings range. */
export function tiltFullDeg(sensitivity: number, d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS): number {
  return clamp(d.tiltFullDeg / Math.max(1e-6, sensitivity), d.tiltFullMinDeg, d.tiltFullMaxDeg);
}

export class TiltModel {
  status: TiltStatus = 'off';
  reason: TiltReason | null = null;
  /** last raw reading */
  beta = 0;
  gamma = 0;
  angle = 0;
  hasReading = false;
  /** neutral pose */
  nBeta = 0;
  nGamma = 0;
  private wantCalibrate = false;
  private startedAt = 0;
  private lastAt = 0;
  private sm = 0;
  private smAt = -1;

  constructor(private d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS) {}

  /** Listening has begun at time t (ms): wait for the first reading. */
  start(t: number): void {
    this.status = 'waiting';
    this.reason = null;
    this.startedAt = t;
    this.hasReading = false;
    this.sm = 0;
    this.smAt = -1;
  }

  stop(): void {
    this.status = 'off';
    this.reason = null;
  }

  fail(reason: TiltReason): void {
    this.status = 'fallback';
    this.reason = reason;
  }

  /** A deviceorientation reading. Null angles (desktop browsers send one such event) are ignored. Returns true if the status changed. */
  reading(beta: number | null, gamma: number | null, angle: number, t: number): boolean {
    if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return false;
    if (this.status === 'off' || this.status === 'fallback' || this.status === 'needs-permission') return false;
    this.beta = beta;
    this.gamma = gamma;
    this.angle = angle;
    this.lastAt = t;
    const first = !this.hasReading;
    this.hasReading = true;
    // the first reading after start() is the neutral pose until calibrate() is used
    if (this.wantCalibrate || first) {
      this.nBeta = beta;
      this.nGamma = gamma;
      this.wantCalibrate = false;
    }
    if (this.status !== 'active') {
      this.status = 'active';
      this.reason = null;
      return true;
    }
    return false;
  }

  /** Time check: the start timeout and stale readings. Returns true if the status changed. */
  check(t: number): boolean {
    if (this.status === 'waiting' && t - this.startedAt >= this.d.tiltTimeoutMs) {
      this.fail('no-reading');
      return true;
    }
    if (this.status === 'active' && t - this.lastAt >= this.d.tiltStaleMs) {
      this.status = 'lost';
      this.reason = 'stopped';
      return true;
    }
    return false;
  }

  /** The current pose becomes neutral (at the next reading if there is none yet). */
  calibrate(): void {
    if (this.hasReading) {
      this.nBeta = this.beta;
      this.nGamma = this.gamma;
    } else {
      this.wantCalibrate = true;
    }
  }

  /** Roll from neutral in degrees, screen orientation applied. */
  roll(): number {
    return screenRoll(wrapDeg(this.beta - this.nBeta), wrapDeg(this.gamma - this.nGamma), this.angle);
  }

  /** Smoothed steer at time t (ms). */
  value(t: number, sensitivity: number, deadDeg: number, invert: boolean): number {
    const target = this.status === 'active' ? tiltSteer(this.roll(), deadDeg, tiltFullDeg(sensitivity, this.d), invert) : 0;
    const dt = this.smAt < 0 ? 1e9 : Math.max(0, t - this.smAt);
    this.smAt = t;
    const tau = this.d.tiltSmoothMs;
    this.sm += (target - this.sm) * (tau > 0 ? 1 - Math.exp(-dt / tau) : 1);
    if (Math.abs(this.sm - target) < 1e-4) this.sm = target;
    return clamp(this.sm, -1, 1);
  }
}
