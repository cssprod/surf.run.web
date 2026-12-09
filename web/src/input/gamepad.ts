// Gamepad (standard mapping), pure: left stick steers (analog), d-pad steers
// (on/off, assisted), A jumps, B or LT crouches (hold to charge; A releases
// it), Start pauses. In the air: LB / RB spin (LB counter-clockwise, RB
// clockwise), the left stick or d-pad pushed up = front flip, down = backflip
// (the caller keeps only pushes made in the air), X or RT grabs.
import { INPUT_DEFAULTS } from './defaults';

export interface PadButtonLike { pressed: boolean; value: number }
export interface GamepadLike { connected?: boolean; axes: ArrayLike<number>; buttons: ArrayLike<PadButtonLike> }

export interface PadState {
  connected: boolean;
  /** analog stick, dead zone removed, -1 to 1 */
  stick: number;
  /** d-pad, -1, 0 or 1 */
  dpad: number;
  jump: boolean;
  crouch: boolean;
  grab: boolean;
  /** the sim's spin command: LB 1, RB -1 */
  spin: number;
  /** -1 stick or d-pad up (front flip), 1 down (backflip), 0 none */
  flip: number;
  start: boolean;
}

export const PAD = { a: 0, b: 1, x: 2, lb: 4, rb: 5, lt: 6, rt: 7, start: 9, up: 12, down: 13, left: 14, right: 15 } as const;

export function newPadState(): PadState {
  return { connected: false, stick: 0, dpad: 0, jump: false, crouch: false, grab: false, spin: 0, flip: 0, start: false };
}

const btn = (p: GamepadLike, i: number, trig: number): boolean => {
  const b = p.buttons[i];
  return !!b && (b.pressed || b.value >= trig);
};

/** Read the first connected pad into `out` (no allocation). */
export function readPads(
  pads: ArrayLike<GamepadLike | null> | null | undefined, out: PadState, d: typeof INPUT_DEFAULTS = INPUT_DEFAULTS,
): PadState {
  out.connected = false; out.stick = 0; out.dpad = 0; out.jump = false; out.crouch = false; out.start = false;
  out.grab = false; out.spin = 0; out.flip = 0;
  if (!pads) return out;
  for (let i = 0; i < pads.length; i++) {
    const p = pads[i];
    if (!p || p.connected === false) continue;
    out.connected = true;
    const ax = p.axes[0] ?? 0;
    const a = Math.abs(ax);
    out.stick = a <= d.padDead ? 0 : Math.sign(ax) * Math.min(1, (a - d.padDead) / (1 - d.padDead));
    out.dpad = (btn(p, PAD.right, d.padTrigger) ? 1 : 0) - (btn(p, PAD.left, d.padTrigger) ? 1 : 0);
    out.jump = btn(p, PAD.a, d.padTrigger);
    out.crouch = btn(p, PAD.b, d.padTrigger) || btn(p, PAD.lt, d.padTrigger);
    out.grab = btn(p, PAD.x, d.padTrigger) || btn(p, PAD.rt, d.padTrigger);
    out.spin = (btn(p, PAD.lb, d.padTrigger) ? 1 : 0) - (btn(p, PAD.rb, d.padTrigger) ? 1 : 0);
    const ay = p.axes[1] ?? 0;
    out.flip = btn(p, PAD.up, d.padTrigger) || ay <= -d.padFlipAxis ? -1 : btn(p, PAD.down, d.padTrigger) || ay >= d.padFlipAxis ? 1 : 0;
    out.start = btn(p, PAD.start, d.padTrigger);
    return out;
  }
  return out;
}
