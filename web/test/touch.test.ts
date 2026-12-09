import { describe, expect, it } from 'vitest';
import { touchSteer, smoothSteer } from '../src/input/touch';
import { Flick } from '../src/input/flick';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import { ev, inRange, kdown, pdown, pmove, pup, rig } from './input-env';

/** A pointerdown that starts on a button and bubbles to the play area, as in the DOM. */
function downOnButton(btn: EventTarget, area: EventTarget, id: number, x: number): void {
  const e = ev('pointerdown', { pointerId: id, clientX: x, clientY: 560, pointerType: 'touch', button: 0 });
  btn.dispatchEvent(e);
  area.dispatchEvent(e);
}

describe('touchSteer (pure)', () => {
  const W = 400;
  it('dead zone around the middle', () => {
    expect(touchSteer(200, 0, W, true, 1, false)).toBe(0);
    expect(touchSteer(200 + 0.04 * W, 0, W, true, 1, false)).toBe(0);
    expect(touchSteer(200 - 0.039 * W, 0, W, true, 1, false)).toBe(0);
  });
  it('0.4 just outside the dead zone, full at 30% of the width, sign = side', () => {
    expect(touchSteer(200 + 0.041 * W, 0, W, true, 1, false)).toBeCloseTo(0.4, 1);
    expect(touchSteer(200 + 0.3 * W, 0, W, true, 1, false)).toBeCloseTo(1, 9);
    expect(touchSteer(200 - 0.3 * W, 0, W, true, 1, false)).toBeCloseTo(-1, 9);
    expect(touchSteer(0, 0, W, true, 1, false)).toBe(-1);
    expect(touchSteer(W, 0, W, true, 1, false)).toBe(1);
    const mid = touchSteer(200 + 0.17 * W, 0, W, true, 1, false);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(1);
  });
  it('respects the area offset', () => {
    expect(touchSteer(100 + 200, 100, W, true, 1, false)).toBe(0);
    expect(touchSteer(100 + 399, 100, W, true, 1, false)).toBe(1);
  });
  it('sensitivity scales the full-steer distance', () => {
    expect(touchSteer(200 + 0.15 * W, 0, W, true, 2, false)).toBeCloseTo(1, 9);
    expect(touchSteer(200 + 0.15 * W, 0, W, true, 1, false)).toBeLessThan(1);
  });
  it('analog off and inside a tube: any hold is a full hold', () => {
    expect(touchSteer(200 + 0.05 * W, 0, W, false, 1, false)).toBe(1);
    expect(touchSteer(200 - 0.05 * W, 0, W, true, 1, true)).toBe(-1);
  });
  it('always in [-1, 1]', () => {
    for (let px = -500; px <= 900; px += 7) {
      for (const s of [0.5, 1, 2]) {
        const v = touchSteer(px, 0, W, true, s, false);
        expect(v).toBeGreaterThanOrEqual(-1);
        expect(v).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('smoothSteer', () => {
  it('eases small changes and snaps big ones, releases and side changes', () => {
    const a = smoothSteer(0.5, 0.6, 1000 / 60, D.touchSmoothMs, D.touchSnap);
    expect(a).toBeGreaterThan(0.5);
    expect(a).toBeLessThan(0.6);
    expect(smoothSteer(0.4, 1, 1000 / 60, D.touchSmoothMs, D.touchSnap)).toBeCloseTo(1, 9);
    expect(smoothSteer(0.7, 0, 16, 50, 0.5)).toBe(0);
    expect(smoothSteer(0.7, -0.5, 16, 50, 0.5)).toBe(-0.5);
    let v = 0.5;
    for (let i = 0; i < 30; i++) v = smoothSteer(v, 0.6, 1000 / 60, 50, 0.5);
    expect(v).toBe(0.6);
  });
});

describe('Flick thresholds', () => {
  it('up and down past flickPx within flickMs', () => {
    const f = new Flick();
    f.reset(0, 100, 300);
    expect(f.move(50, 100, 300 - D.flickPx / 2)).toBe(null);
    expect(f.move(100, 102, 300 - D.flickPx - 1)).toBe('up');
    f.reset(0, 100, 300);
    expect(f.move(80, 100, 300 + D.flickPx)).toBe('down');
  });
  it('too slow is not a flick', () => {
    const f = new Flick();
    f.reset(0, 100, 300);
    for (let t = 20; t <= 600; t += 20) expect(f.move(t, 100, 300 - t * 0.1)).toBe(null); // 0.1 px/ms
  });
  it('mostly sideways is not a flick', () => {
    const f = new Flick();
    f.reset(0, 100, 300);
    expect(f.move(60, 100 + 80, 300 - D.flickPx - 5)).toBe(null);
  });
  it('just under the distance is not a flick', () => {
    const f = new Flick();
    f.reset(0, 100, 300);
    expect(f.move(50, 100, 300 - (D.flickPx - 1))).toBe(null);
  });
});

describe('Controls: touch', () => {
  it('holding the right side steers right, left side left; lifting stops', () => {
    const r = rig();
    pdown(r.area, 1, 390);
    expect(r.tick().steer).toBe(1);
    pmove(r.win, 1, 10);
    expect(r.tick().steer).toBe(-1);
    pup(r.win, 1);
    expect(r.tick().steer).toBe(0);
  });

  it('a touch that begins on a button never steers', () => {
    const r = rig();
    for (const [btn, act] of [[r.jl, 'jump'], [r.jr, 'jump'], [r.cl, 'crouch'], [r.cr, 'crouch']] as const) {
      downOnButton(btn, r.area, 7, btn === r.jl || btn === r.cl ? 5 : 395);
      let i = r.tick();
      expect(i.steer).toBe(0);
      expect(i[act]).toBe(true);
      pmove(r.win, 7, 395); // dragging off the button still does not steer
      pmove(r.win, 7, 5, 100); // nor flick
      i = r.tick();
      expect(i.steer).toBe(0);
      expect(r.c.state[act === 'jump' ? 'jumpButton' : 'crouchButton']).toBe(true);
      pup(r.win, 7);
      i = r.tick();
      expect(i.jump || i.crouch).toBe(false);
    }
  });

  it('two fingers: one steers while the other holds JUMP, then CROUCH', () => {
    const r = rig();
    pdown(r.area, 1, 380);
    downOnButton(r.jl, r.area, 2, 10);
    let i = r.tick();
    expect(i.steer).toBe(1);
    expect(i.jump).toBe(true);
    pup(r.win, 2);
    downOnButton(r.cl, r.area, 3, 10);
    i = r.tick();
    expect(i.steer).toBe(1);
    expect(i.jump).toBe(false);
    expect(i.crouch).toBe(true);
    pup(r.win, 1);
    i = r.tick();
    expect(i.steer).toBe(0);
    expect(i.crouch).toBe(true);
  });

  it('newest steering finger wins', () => {
    const r = rig();
    pdown(r.area, 1, 390);
    pdown(r.area, 2, 10);
    expect(r.tick().steer).toBe(-1);
    pup(r.win, 2);
    expect(r.tick().steer).toBe(1);
  });

  it('onButton reports the element pressed and released', () => {
    const r = rig();
    const seen: string[] = [];
    r.c.onButton = (a, down, el) => seen.push(`${a}:${down}:${el === (r.jr as never)}`);
    downOnButton(r.jr, r.area, 4, 390);
    pup(r.win, 4);
    expect(seen).toEqual(['jump:true:true', 'jump:false:true']);
  });

  it('flick up on the steering touch jumps (held until lift), flick down crouches', () => {
    const r = rig();
    pdown(r.area, 1, 380, 400);
    r.tick();
    r.clock.t += 30;
    pmove(r.win, 1, 380, 400 - D.flickPx - 4);
    let i = r.tick();
    expect(i.jump).toBe(true);
    expect(i.steer).toBe(1); // still steering
    r.clock.t += 300;
    i = r.tick();
    expect(i.jump).toBe(true); // keep the thumb up to spin
    pup(r.win, 1);
    expect(r.tick().jump).toBe(false);

    pdown(r.area, 2, 20, 300);
    r.clock.t += 40;
    pmove(r.win, 2, 20, 300 + D.flickPx + 4);
    i = r.tick();
    expect(i.crouch).toBe(true);
    expect(i.jump).toBe(false);
    expect(i.steer).toBe(-1);
  });

  it('a slow vertical drag is not a flick', () => {
    const r = rig();
    pdown(r.area, 1, 380, 400);
    for (let k = 1; k <= 30; k++) {
      r.clock.t += 20;
      pmove(r.win, 1, 380, 400 - k * 2);
      const i = r.c.sample();
      expect(i.jump || i.crouch).toBe(false);
    }
  });

  it('analog touch eases small moves, analog off gives full steer', () => {
    const r = rig();
    pdown(r.area, 1, 200 + 0.1 * 400);
    const a = r.tick().steer;
    expect(a).toBeGreaterThan(0.4);
    expect(a).toBeLessThan(1);
    r.c.setOptions({ analogTouch: false });
    expect(r.tick().steer).toBe(1);
  });

  it('inside a tube any hold is a full hold', () => {
    const r = rig();
    r.c.setRider('ride', 0, 1);
    pdown(r.area, 1, 200 + 0.06 * 400);
    expect(r.tick().steer).toBe(1);
  });

  it('a mouse right-click does not steer; blur releases everything', () => {
    const r = rig();
    r.area.dispatchEvent(ev('pointerdown', { pointerId: 9, clientX: 390, clientY: 1, pointerType: 'mouse', button: 2 }));
    expect(r.tick().steer).toBe(0);
    pdown(r.area, 1, 390);
    kdown(r.win, 'Space');
    r.win.dispatchEvent(new Event('blur'));
    const i = r.tick();
    expect(i.steer).toBe(0);
    expect(i.jump).toBe(false);
  });

  it('every touch sample is in range and the same object is reused', () => {
    const r = rig();
    const first = r.tick();
    for (let k = 0; k < 200; k++) {
      const id = k % 3;
      if (k % 7 === 0) pdown(r.area, id, (k * 37) % 500 - 50, 300);
      else if (k % 11 === 0) pup(r.win, id);
      else pmove(r.win, id, (k * 53) % 500 - 50, (k * 29) % 600);
      const i = r.tick();
      expect(inRange(i)).toBe(true);
      expect(i).toBe(first);
    }
  });
});
