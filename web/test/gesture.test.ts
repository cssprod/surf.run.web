import { describe, expect, it } from 'vitest';
import { AirGesture } from '../src/input/gesture';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import { pdown, pmove, pup, rig } from './input-env';

/** Points of `turns` circles of radius `r` around (cx, cy), `n` per circle, clockwise on screen when dir = 1. */
function circle(cx: number, cy: number, r: number, turns: number, dir: 1 | -1, n = 24): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i <= turns * n; i++) {
    const a = -Math.PI / 2 + dir * (2 * Math.PI * i) / n;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

describe('AirGesture (pure)', () => {
  it('a clockwise circle is the sim spin -1 until one turn is done; counter-clockwise is 1', () => {
    for (const dir of [1, -1] as const) {
      const g = new AirGesture();
      const pts = circle(200, 400, 45, 1, dir);
      g.take(1, pts[0]![0], pts[0]![1], 0.3);
      for (const [x, y] of pts) g.move(x, y);
      g.update(0, true, 0, 0);
      expect(g.spin).toBe(-dir);
      expect(g.holding).toBe(true);
      g.update(16, true, -dir * 200, 0);
      expect(g.spin).toBe(-dir);
      g.update(32, true, -dir * 360, 0);
      expect(g.spin).toBe(0); // one turn done
      expect(g.holding).toBe(false);
    }
  });
  it('three quarters of a circle already counts as one; two circles ask for 720', () => {
    const g = new AirGesture();
    const pts = circle(200, 400, 45, 0.75, 1);
    g.take(1, pts[0]![0], pts[0]![1], 0);
    for (const [x, y] of pts) g.move(x, y);
    g.update(0, true, -360, 0);
    expect(g.spin).toBe(0);
    const h = new AirGesture();
    const two = circle(200, 400, 45, 2, 1);
    h.take(1, two[0]![0], two[0]![1], 0);
    for (const [x, y] of two) h.move(x, y);
    h.update(0, true, -360, 0);
    expect(h.spin).toBe(-1);
    h.update(0, true, -720, 0);
    expect(h.spin).toBe(0);
  });
  it('a small arc or a zigzag (steering) is no spin', () => {
    const g = new AirGesture();
    const arc = circle(200, 400, 45, 0.3, 1);
    g.take(1, arc[0]![0], arc[0]![1], 0);
    for (const [x, y] of arc) g.move(x, y);
    g.update(0, true, 0, 0);
    expect(g.spin).toBe(0);
    const z = new AirGesture();
    z.take(2, 200, 400, 0);
    for (let i = 0; i < 40; i++) z.move(200 + (i % 2 ? 40 : -40), 400 + (i % 3));
    z.update(0, true, 0, 0);
    expect([z.spin, z.flip]).toEqual([0, 0]);
  });
  it('push up and hold = front flip (-1), push down = backflip (1); a quick pass does not flip', () => {
    for (const [dy, want] of [[-1, -1], [1, 1]] as const) {
      const g = new AirGesture();
      g.take(1, 200, 400, 0);
      g.move(200, 400 + dy * (D.flipPx + 6));
      g.update(1000, true, 0, 0);
      expect(g.flip).toBe(0); // not held yet
      g.update(1000 + D.flipHoldMs, true, 0, 0);
      expect(g.flip).toBe(want);
      // let go before the turn is done: the flip is still finished
      g.move(200, 400);
      g.update(1200, true, 0, want * 200);
      expect(g.flip).toBe(want);
      g.update(1300, true, 0, want * 362);
      expect(g.flip).toBe(0);
    }
    const q = new AirGesture();
    q.take(1, 200, 400, 0);
    q.move(200, 340);
    q.update(0, true, 0, 0);
    q.move(200, 400);
    q.update(D.flipHoldMs + 5, true, 0, 0);
    expect(q.flip).toBe(0);
  });
  it('held past a full flip asks for another; nothing in a hop', () => {
    const g = new AirGesture();
    g.take(1, 200, 400, 0);
    g.move(200, 340);
    g.update(0, true, 0, 0);
    g.update(D.flipHoldMs, true, 0, 0);
    g.update(500, true, 0, -365);
    expect(g.flip).toBe(-1); // still pushed: second flip
    const h = new AirGesture();
    h.take(1, 200, 400, 0);
    for (const [x, y] of circle(200, 400, 45, 1, 1)) h.move(x, y);
    h.update(0, false, 0, 0);
    expect(h.spin).toBe(0);
  });
});

describe('Controls: air gestures with the steering finger', () => {
  const air = (r: ReturnType<typeof rig>, launch: 'ramp' | 'hop' = 'ramp', spin = 0, flip = 0): void => {
    r.c.setRider('air', 0, 0);
    r.c.setAir(launch, spin, flip);
  };
  it('steers until a circle is recognised, then keeps the steer of the air start while spinning', () => {
    const r = rig();
    pdown(r.area, 1, 330, 600); // right of the middle: steering right
    r.c.setRider('ride', 0, 0);
    const s0 = r.tick().steer;
    expect(s0).toBeGreaterThan(0);
    air(r);
    expect(r.tick().steer).toBe(s0);
    const pts = circle(300, 560, 40, 1, -1);
    let spun = 0;
    for (const [x, y] of pts) {
      pmove(r.win, 1, x, y);
      const i = r.tick();
      if (i.spin !== 0) { spun = i.spin; expect(i.steer).toBe(s0); }
    }
    expect(spun).toBe(1); // counter-clockwise on screen = Frontside (sim 1)
    expect(r.c.state.gesture).toBe(true);
    air(r, 'ramp', 360, 0);
    const done = r.tick();
    expect(done.spin).toBe(0);
    expect(r.c.state.gesture).toBe(false);
  });
  it('a held push up flips forward; landing clears everything', () => {
    const r = rig();
    pdown(r.area, 1, 330, 600);
    air(r);
    r.tick();
    pmove(r.win, 1, 330, 600 - D.flipPx - 10);
    r.tick();
    r.clock.t += D.flipHoldMs;
    expect(r.tick().flip).toBe(-1);
    r.c.setRider('ride', 0, 0);
    r.c.setAir('', 0, 0);
    const i = r.tick();
    expect([i.flip, i.spin]).toEqual([0, 0]);
  });
  it('a push that began just before the launch still flips; an old one does not', () => {
    const r = rig();
    pdown(r.area, 1, 330, 600);
    r.c.setRider('ride', 0, 0);
    for (let n = 0; n < 30; n++) r.tick();
    pmove(r.win, 1, 330, 600 - D.flipPx - 10); // the thumb flicks up as the rider reaches the lip ...
    r.tick(); r.tick();
    air(r);                                    // ... two frames before the launch
    r.tick();
    r.clock.t += D.flipHoldMs;
    expect(r.tick().flip).toBe(-1);
    // a finger that has rested high for a while is just where the player steers from
    const q = rig();
    pdown(q.area, 1, 330, 600);
    q.c.setRider('ride', 0, 0);
    q.tick();
    pmove(q.win, 1, 330, 600 - D.flipPx - 10);
    for (let n = 0; n < 30; n++) q.tick();
    air(q);
    for (let n = 0; n < 20; n++) expect(q.tick().flip).toBe(0);
  });
  it('the grab finger steers once the rider has landed', () => {
    const r = rig();
    pdown(r.area, 1, 330, 600);
    air(r);
    r.tick();
    pdown(r.area, 2, 60, 600);
    expect(r.tick().grab).toBe(true);
    pup(r.win, 1);
    r.c.setRider('ride', 0, 0);
    r.c.setAir('', 0, 0);
    const i = r.tick();
    expect(i.grab).toBe(false);
    expect(i.steer).toBeLessThan(0);
  });
  it('a quick sideways flick spins that way; a second flick asks for another turn; a slow slide only steers', () => {
    for (const dir of [1, -1] as const) {
      const r = rig();
      pdown(r.area, 1, 300, 600);
      air(r);
      r.tick();
      // 60 px in three frames (50 ms): a flick
      for (let i = 1; i <= 3; i++) { pmove(r.win, 1, 300 + dir * 20 * i, 600); r.tick(); }
      const i1 = r.tick();
      expect(i1.spin).toBe(-dir); // right = clockwise on screen = Backside (sim -1)
      expect(r.c.state.gesture).toBe(true);
      // half way round, a second flick the same way: two turns
      air(r, 'ramp', 200, 0);
      for (let n = 0; n < 15; n++) r.tick();     // the finger rests
      for (let i = 1; i <= 3; i++) { pmove(r.win, 1, 360 * (dir > 0 ? 1 : 0) + 120 * (dir > 0 ? 0 : 1) + dir * 20 * i, 600); r.tick(); }
      air(r, 'ramp', 360, 0);
      expect(r.tick().spin).toBe(-dir);
      air(r, 'ramp', 720, 0);
      expect(r.tick().spin).toBe(0);
    }
    // the same 60 px over half a second is steering
    const q = rig();
    pdown(q.area, 1, 300, 600);
    air(q);
    q.tick();
    for (let i = 1; i <= 30; i++) { pmove(q.win, 1, 300 + 2 * i, 600); expect(q.tick().spin).toBe(0); }
  });
  it('in a big air the power pad grabs; in a hop and on the water it does not', () => {
    const r = rig();
    r.c.setRider('ride', 0, 0);
    pdown(r.pad, 7, 40, 700);
    expect(r.tick().grab).toBe(false);
    air(r, 'hop');
    expect(r.tick().grab).toBe(false);
    air(r, 'ramp');
    expect(r.tick().grab).toBe(true);
    pup(r.win, 7);
    expect(r.tick().grab).toBe(false);
  });
  it('a hop gets no gestures; a second finger in a big air grabs', () => {
    const r = rig();
    pdown(r.area, 1, 330, 600);
    air(r, 'hop');
    for (const [x, y] of circle(300, 560, 40, 1, 1)) { pmove(r.win, 1, x, y); expect(r.tick().spin).toBe(0); }
    air(r, 'ramp');
    pdown(r.area, 2, 60, 600);
    expect(r.tick().grab).toBe(true);
    pup(r.win, 2);
    expect(r.tick().grab).toBe(false);
  });
});
