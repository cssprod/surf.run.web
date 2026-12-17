// The drawn state between two sim ticks (view only; the sim and replays never
// see it). The sim steps at a fixed 60 Hz, but frames come at the screen's
// rate (60, 90, 120 Hz) and at uneven times on a phone: a frame advances 0, 1
// or 2 ticks, and drawing the newest tick as is makes the rider, the camera
// and the water judder. The run loop keeps the tick before the newest one and
// draws `lerpState(prev, cur, acc / dt)`: the continuous numbers are blended,
// everything else (mode, events, counters, the tick itself) is the newest
// tick's, so events and sounds still fire on the tick they happen.
import type { SimState } from '@sim';

/** Writes into `out` the state `alpha` (0..1) of the way from `prev` to `cur`. `W` is the strip's half-width (x wraps in a tube). */
export function lerpState(prev: SimState, cur: SimState, alpha: number, W: number, out: SimState): SimState {
  Object.assign(out, cur);
  const a = alpha < 0 ? 0 : alpha > 1 ? 1 : alpha;
  // only between consecutive ticks, and never across a wipeout or a revive (the rider is put somewhere else)
  if (a >= 1 || prev.tick !== cur.tick - 1 || prev.mode === 'wiped' || cur.mode === 'wiped') return out;
  const b = 1 - a;
  out.s = prev.s * b + cur.s * a;
  out.v = prev.v * b + cur.v * a;
  out.vx = prev.vx * b + cur.vx * a;
  out.tubeK = prev.tubeK * b + cur.tubeK * a;
  // x wraps across the seam at the top of a tube: blend the short way round
  let dx = cur.x - prev.x;
  if (dx > W) dx -= 2 * W;
  else if (dx < -W) dx += 2 * W;
  let x = prev.x + dx * a;
  if (x > W) x -= 2 * W;
  else if (x <= -W) x += 2 * W;
  out.x = x;
  // height: from the water (ride) up into the air and back down are both continuous
  out.h = Math.max(0, prev.h * b + cur.h * a);
  out.vh = prev.vh * b + cur.vh * a;
  // spins and flips restart at a launch: blend them only inside one air
  if (prev.mode === 'air' && cur.mode === 'air' && prev.launchTick === cur.launchTick) {
    out.spin = prev.spin * b + cur.spin * a;
    out.flip = prev.flip * b + cur.flip * a;
  }
  return out;
}
