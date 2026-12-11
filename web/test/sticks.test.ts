// The Sticks scheme (web/src/input/sticks.ts) through the real Controls: two
// thumbs, no buttons. Unit checks of each rule, then finger bots that play
// whole levels with only a steer thumb and a trick thumb (and a second finger
// for grabs), through Controls.sample() -> quantize -> step, as the game does.
import { describe, expect, it } from 'vitest';
import { ALL_LEVELS } from '../../levels/index';
import { cleanBot, showOffBot, type Bot } from '../../tools/bots';
import {
  BOARDS, DEFAULT_TUNING, applyLoadout, compileLevel, createState, quantize, rng, step, summarize, tubeK,
  type Course, type Input, type SimState, type Tuning,
} from '../../sim/src/index';
import { INPUT_DEFAULTS as D } from '../src/input/defaults';
import { ev, inRange, pdown, pmove, pup, rig, type Rig } from './input-env';

const T = DEFAULT_TUNING;
/** the rig's play area is 0..400: the trick stick on the left half (the default side), steering on the right */
const TX = 100, SX = 300, Y = 600;
const STEER = 1, TRICK = 2, GRAB2 = 3;
const pcancel = (w: EventTarget, id: number): boolean => w.dispatchEvent(ev('pointercancel', { pointerId: id, pointerType: 'touch' }));

function onWater(r: Rig): void { r.c.setRider('ride', 0, 0); r.c.setAir('', 0, 0); }
function inAir(r: Rig, launch: 'lip' | 'hop' = 'lip', spin = 0, flip = 0): void { r.c.setRider('air', 0, 0); r.c.setAir(launch, spin, flip); }

describe('Sticks: steering thumb', () => {
  it('a floating stick: the landing point is the centre; sideways drag steers, full at the full drag; centre holds the line', () => {
    const r = rig('sticks');
    onWater(r);
    pdown(r.area, STEER, SX, Y);
    expect(r.tick().steer).toBe(0);
    pmove(r.win, STEER, SX + D.stickDeadPx + D.stickSteerPx, Y);
    expect(r.tick().steer).toBe(1);
    pmove(r.win, STEER, SX - D.stickDeadPx - D.stickSteerPx / 2, Y);
    const half = r.tick().steer;
    expect(half).toBeLessThan(-D.touchMin);
    expect(half).toBeGreaterThan(-1);
    // pulled far past full lock the centre follows, so coming back a little turns the other way at once
    pmove(r.win, STEER, SX - 300, Y);
    expect(r.tick().steer).toBe(-1);
    pmove(r.win, STEER, SX - 300 + 2 * (D.stickDeadPx + D.stickSteerPx) - 1, Y);
    expect(r.tick().steer).toBeGreaterThan(0.9);
    // vertical drag does not steer, crouch or jump
    pup(r.win, STEER);
    pdown(r.area, STEER, SX, Y);
    pmove(r.win, STEER, SX, Y - 120);
    const o = r.tick();
    expect([o.steer, o.jump, o.crouch]).toEqual([0, false, false]);
    pup(r.win, STEER);
    expect(r.tick().steer).toBe(0);
  });

  it('inside a tube any push is a full push', () => {
    const r = rig('sticks');
    r.c.setRider('ride', 0, 1);
    pdown(r.area, STEER, SX, Y);
    pmove(r.win, STEER, SX + D.stickDeadPx + 3, Y);
    expect(r.tick().steer).toBe(1);
  });

  it('the Controls side swaps the sticks', () => {
    const r = rig('sticks');
    r.c.setSide('right');
    onWater(r);
    pdown(r.area, TRICK, SX, Y);
    expect(r.tick().crouch).toBe(true);
    pdown(r.area, STEER, TX, Y);
    pmove(r.win, STEER, TX - 80, Y);
    expect(r.tick().steer).toBe(-1);
  });
});

describe('Sticks: trick thumb on the water', () => {
  it('touch = crouch; lift = jump (crouch let go on the same tick, so the sim uses the charge); then nothing', () => {
    const r = rig('sticks');
    onWater(r);
    pdown(r.area, TRICK, TX, Y);
    for (let k = 0; k < 20; k++) { const o = r.tick(); expect([o.crouch, o.jump]).toEqual([true, false]); }
    pup(r.win, TRICK);
    const o = r.tick();
    expect([o.crouch, o.jump]).toEqual([false, true]);
    const p = r.tick();
    expect([p.crouch, p.jump]).toEqual([false, false]);
  });

  it('a flick up while held jumps at once; lifting afterwards does nothing', () => {
    const r = rig('sticks');
    onWater(r);
    pdown(r.area, TRICK, TX, Y);
    r.tick();
    pmove(r.win, TRICK, TX + 3, Y - D.stickFlickPx - 2);
    const o = r.tick();
    expect([o.crouch, o.jump]).toEqual([false, true]);
    expect(r.tick().crouch).toBe(false);
    pup(r.win, TRICK);
    const p = r.tick();
    expect([p.crouch, p.jump]).toEqual([false, false]);
  });

  it('pulled down and lifted there: stand up without a jump (a clean duck); a cancelled touch never jumps', () => {
    const r = rig('sticks');
    onWater(r);
    pdown(r.area, TRICK, TX, Y);
    r.tick();
    pmove(r.win, TRICK, TX, Y + 40);
    expect(r.tick().crouch).toBe(true);
    pup(r.win, TRICK);
    expect(r.tick().jump).toBe(false);
    pdown(r.area, TRICK, TX, Y);
    r.tick();
    pcancel(r.win, TRICK);
    const o = r.tick();
    expect([o.crouch, o.jump]).toEqual([false, false]);
  });

  it('nothing on screen to press: the steer and trick thumbs work together', () => {
    const r = rig('sticks');
    onWater(r);
    pdown(r.area, STEER, SX, Y);
    pmove(r.win, STEER, SX + 80, Y);
    pdown(r.area, TRICK, TX, Y);
    const o = r.tick();
    expect([o.steer, o.crouch]).toEqual([1, true]);
    // a second touch on the trick side while the trick thumb is down steers (two thumbs = steer + trick)
    pup(r.win, STEER);
    pdown(r.area, 9, TX + 30, Y);
    pmove(r.win, 9, TX + 30 + 80, Y);
    expect(r.tick().steer).toBe(1);
  });
});

describe('Sticks: trick thumb in a big air', () => {
  it('drag sideways spins that way until the turn is done; right = clockwise = the sim\'s -1', () => {
    const r = rig('sticks');
    inAir(r);
    pdown(r.area, TRICK, TX, Y);
    pmove(r.win, TRICK, TX + 40, Y);
    expect(r.tick().spin).toBe(-1);
    // back to the centre: the picked turn still finishes
    pmove(r.win, TRICK, TX, Y);
    inAir(r, 'lip', -200, 0);
    expect(r.tick().spin).toBe(-1);
    inAir(r, 'lip', -360, 0);
    expect(r.tick().spin).toBe(0);
    // out again the other way: another trick (a spin the other way)
    pmove(r.win, TRICK, TX - 40, Y);
    expect(r.tick().spin).toBe(1);
  });

  it('held the same way after a turn: one more; up = front flip, down = backflip', () => {
    const r = rig('sticks');
    inAir(r);
    pdown(r.area, TRICK, TX, Y);
    pmove(r.win, TRICK, TX - 40, Y);
    expect(r.tick().spin).toBe(1);
    inAir(r, 'lip', 360, 0);
    expect(r.tick().spin).toBe(1);
    inAir(r, 'lip', 720, 0);
    pup(r.win, TRICK);
    expect(r.tick().spin).toBe(0);
    const f = rig('sticks');
    inAir(f);
    pdown(f.area, TRICK, TX, Y);
    pmove(f.win, TRICK, TX, Y - 40);
    expect(f.tick().flip).toBe(-1);
    const b = rig('sticks');
    inAir(b);
    pdown(b.area, TRICK, TX, Y);
    pmove(b.win, TRICK, TX + 5, Y + 40);
    expect(b.tick().flip).toBe(1);
  });

  it('held still grabs after a moment; a second finger grabs at once; a hop gets no tricks', () => {
    const r = rig('sticks');
    inAir(r);
    pdown(r.area, TRICK, TX, Y);
    expect(r.tick().grab).toBe(false);
    let grabbed = false;
    for (let k = 0; k < 12; k++) grabbed = r.tick().grab || grabbed;
    expect(grabbed).toBe(true);
    const g = rig('sticks');
    inAir(g);
    pdown(g.area, TRICK, TX, Y);
    pdown(g.area, GRAB2, TX + 50, Y - 50);
    expect(g.tick().grab).toBe(true);
    const h = rig('sticks');
    inAir(h, 'hop');
    pdown(h.area, TRICK, TX, Y);
    pmove(h.win, TRICK, TX + 40, Y);
    const o = h.tick();
    expect([o.spin, o.flip, o.grab]).toEqual([0, 0, false]);
  });

  it('a thumb held into the air starts from where it is; still down at the landing it does nothing until lifted', () => {
    const r = rig('sticks');
    onWater(r);
    pdown(r.area, TRICK, TX, Y);
    pmove(r.win, TRICK, TX, Y + 40); // pulled down while riding up (crouched)
    expect(r.tick().crouch).toBe(true);
    inAir(r);
    expect(r.tick().flip).toBe(0); // the old pull does not flip
    pmove(r.win, TRICK, TX, Y);    // up from there: a front flip
    expect(r.tick().flip).toBe(-1);
    inAir(r, 'lip', 0, -360);
    r.tick();
    onWater(r);
    const o = r.tick();
    expect([o.crouch, o.jump, o.flip]).toEqual([false, false, 0]);
    pup(r.win, TRICK);
    expect(r.tick().jump).toBe(false);
  });
});

// ------------------------------------------------------------------ finger bots

/** A player with two thumbs (and a spare finger for grabs) on the Sticks scheme. */
class Thumbs {
  private steer = false; private sx = SX;
  private trick: 'off' | 'load' | 'air' = 'off';
  private tx = TX; private ty = Y;
  private aim = 0;
  private grab2 = false;
  events = 0;
  constructor(private r: Rig) {}

  want(i: Input, st: SimState): void {
    const r = this.r;
    const big = st.mode === 'air' && st.launch !== 'hop' && st.launch !== '';
    // ---- steering thumb: always down, offset for the steer wanted; the centre holds the line
    const s = Math.abs(i.steer) < D.touchMin * 0.7 ? 0 : i.steer;
    const off = s === 0 ? 0 : Math.sign(s) * (D.stickDeadPx + 0.5 + Math.max(0, (Math.abs(s) - D.touchMin) / (1 - D.touchMin)) * D.stickSteerPx);
    if (!this.steer) { pdown(r.area, STEER, SX, Y); this.steer = true; this.sx = SX; this.events++; }
    if (Math.abs(SX + off - this.sx) > 0.25) { this.sx = SX + off; pmove(r.win, STEER, this.sx, Y); this.events++; }

    // ---- trick thumb
    if (big) {
      if (this.trick === 'load') this.trick = 'air';
      const aim = i.spin !== 0 ? (i.spin > 0 ? 1 : 2) : i.flip !== 0 ? (i.flip < 0 ? 3 : 4) : 0;
      if (aim !== 0 && this.trick === 'off') { this.tx = TX; this.ty = Y; pdown(r.area, TRICK, TX, Y); this.trick = 'air'; this.events++; this.aim = 0; }
      if (this.trick === 'air' && aim !== this.aim) {
        this.aim = aim;
        const [dx, dy] = aim === 1 ? [-40, 0] : aim === 2 ? [40, 0] : aim === 3 ? [0, -40] : aim === 4 ? [0, 40] : [0, 0];
        // relative to where the thumb was when the air began
        pmove(r.win, TRICK, this.tx + dx, this.ty + dy); this.events++;
      }
      if (i.grab && !this.grab2) { pdown(r.area, GRAB2, TX + 60, Y - 80); this.grab2 = true; this.events++; }
      if (!i.grab && this.grab2) { pup(r.win, GRAB2); this.grab2 = false; this.events++; }
      return;
    }
    if (this.grab2) { pup(r.win, GRAB2); this.grab2 = false; this.events++; }
    if (this.trick === 'air') { pup(r.win, TRICK); this.trick = 'off'; this.events++; }
    if (i.jump) {
      // lift a held thumb, or touch and flick up at once
      if (this.trick === 'load') { pup(r.win, TRICK); this.trick = 'off'; this.events++; }
      else { pdown(r.area, TRICK, TX, Y); pmove(r.win, TRICK, TX, Y - D.stickFlickPx - 4); this.events += 2; this.trick = 'air'; }
    } else if (i.crouch) {
      if (this.trick === 'off') { this.tx = TX; this.ty = Y; pdown(r.area, TRICK, TX, Y); this.trick = 'load'; this.events++; }
    } else if (this.trick === 'load') {
      // stand up without a jump: pull down, lift
      pmove(r.win, TRICK, TX, Y + 40); pup(r.win, TRICK); this.trick = 'off'; this.events += 2;
    }
  }

  liftAll(): void {
    for (const id of [STEER, TRICK, GRAB2]) pup(this.r.win, id);
    this.steer = this.grab2 = false;
    this.trick = 'off';
  }
}

interface ThumbRun { end: SimState; revives: number; phantom: number }

function thumbRun(c: Course, t: Tuning, bot: Bot, revives: number): ThumbRun {
  const r = rig('sticks');
  r.c.setTuning(t);
  const hand = new Thumbs(r);
  let st = createState(c, t);
  let left = revives, used = 0, phantom = 0;
  while (st.mode !== 'done' && st.tick < 60000) {
    if (st.mode === 'wiped') {
      if (left-- <= 0) break;
      hand.liftAll();
      r.c.releaseAll();
      r.c.requestRevive();
      used++;
    } else hand.want(bot(st), st);
    r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, t));
    r.c.setAir(st.launch, st.spin, st.flip);
    const raw = r.tick();
    if (!inRange(raw)) throw new Error(`input out of range at tick ${st.tick}: ${JSON.stringify(raw)}`);
    const i = quantize(raw);
    if (st.mode !== 'air' && (i.spin !== 0 || i.flip !== 0 || i.grab)) phantom++;
    if (i.jump && i.crouch) phantom++;
    st = step(st, i, t, c);
  }
  hand.liftAll();
  r.c.setRider('ride', st.x, 0);
  r.c.setAir('', 0, 0);
  r.tick();
  const rest = r.tick();
  expect([rest.jump, rest.crouch, rest.grab, rest.spin, rest.flip], 'everything released at the end').toEqual([false, false, false, 0, 0]);
  return { end: st, revives: used, phantom };
}

describe('Sticks finger bots: the clean line with two thumbs', () => {
  it.each(ALL_LEVELS.map((L) => [L.id, L] as const))('%s: a careful player finishes with the sticks and nothing else', (_id, L) => {
    const c = compileLevel(L, T);
    const r = thumbRun(c, T, cleanBot(c, T), 2);
    expect(r.end.mode, `stopped at ${r.end.s.toFixed(0)} of ${c.length.toFixed(0)} (${r.end.cause})`).toBe('done');
    expect(r.revives).toBeLessThanOrEqual(2);
    expect(r.phantom).toBe(0);
  });
});

describe('Sticks finger bots: every trick with the trick thumb', () => {
  const total = { spins: 0, flips: 0, grabs: 0, perfects: 0, tricks: 0 };
  it.each(ALL_LEVELS.map((L) => [L.id, L] as const))('%s: spins, flips and grabs land, no trick input on the water', (_id, L) => {
    const t = applyLoadout(T, BOARDS.find((b) => b.id === 'fish')!, {}, 99, 2);
    const c = compileLevel(L, t);
    const r = thumbRun(c, t, showOffBot(c, t, 2), 6);
    const sum = summarize(r.end, c, t);
    total.spins += sum.spins; total.flips += sum.flips; total.grabs += sum.grabs; total.perfects += sum.perfects; total.tricks += sum.tricks;
    expect(r.phantom, 'trick inputs on the water, or jump with crouch').toBe(0);
    expect(r.end.s, 'most of the level ridden').toBeGreaterThan(c.length * 0.6);
    expect(sum.tricks, 'tricks landed with the sticks').toBeGreaterThan(0);
  });
  it('over the campaign the sticks land spins, flips, grabs and perfect launches', () => {
    expect(total.spins).toBeGreaterThan(3);
    expect(total.flips).toBeGreaterThan(3);
    expect(total.grabs).toBeGreaterThan(3);
    expect(total.perfects).toBeGreaterThan(0);
  });
});

describe('Sticks: mashing the screen', () => {
  it.each([1, 2, 3, 4])('seed %i: random touches never leave an input stuck, never act on the water as a trick', (seed) => {
    const L = ALL_LEVELS[seed % ALL_LEVELS.length]!;
    const c = compileLevel(L, T);
    const r = rig('sticks');
    const rnd = rng(seed * 104729);
    let st = createState(c, T);
    const down = new Set<number>();
    for (let n = 0; n < 9000 && st.mode !== 'done'; n++) {
      if (st.mode === 'wiped') r.c.requestRevive();
      const k = rnd() < 0.5 ? 0 : 1 + Math.floor(rnd() * 3);
      for (let j = 0; j < k; j++) {
        const id = 1 + Math.floor(rnd() * 4);
        const what = rnd();
        if (!down.has(id) && what < 0.5) { pdown(r.area, id, rnd() * 400, 300 + rnd() * 400); down.add(id); }
        else if (down.has(id) && what < 0.75) pmove(r.win, id, rnd() * 400, 300 + rnd() * 400);
        else if (down.has(id)) { (rnd() < 0.2 ? pcancel : pup)(r.win, id); down.delete(id); }
      }
      if (rnd() < 0.002) { r.c.releaseAll(); down.clear(); }
      r.c.setRider(st.mode === 'air' ? 'air' : 'ride', st.x, tubeK(st.s, c.segs[st.seg]!, T));
      r.c.setAir(st.launch, st.spin, st.flip);
      const raw = r.tick();
      expect(inRange(raw)).toBe(true);
      if (down.size === 0) expect([raw.crouch, raw.grab, raw.steer], `tick ${n}: an input with no finger`).toEqual([false, false, 0]);
      if (st.mode !== 'air') expect([raw.spin, raw.flip, raw.grab]).toEqual([0, 0, false]);
      expect(raw.jump && raw.crouch, `tick ${n}: jump and crouch together`).toBe(false);
      st = step(st, quantize(raw), T, c);
    }
    for (const id of down) pup(r.win, id);
    r.c.setRider('ride', 0, 0);
    r.c.setAir('', 0, 0);
    r.tick();
    const rest = r.tick();
    expect([rest.jump, rest.crouch, rest.grab, rest.spin, rest.flip]).toEqual([false, false, false, 0, 0]);
  });
});
